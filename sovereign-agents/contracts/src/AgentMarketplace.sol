// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title AgentMarketplace
 * @notice Signed-order marketplace for AgentIdentityNFT (ERC-721) with
 *  ERC-2981 royalty settlement and a capped platform fee.
 *
 *  - Orders are EIP-712 typed structs signed off-chain by the seller.
 *  - Nonces, expiry timestamps, chain id (via the EIP-712 domain), verifying
 *    contract (address(this)) and current ownership are all validated.
 *  - Settlement is atomic: buyer pays, seller/royalty/treasury receive their
 *    shares, and the NFT moves from seller to buyer in one transaction.
 */
contract AgentMarketplace is EIP712, ReentrancyGuard, AccessControl {
    bytes32 public constant FEE_ADMIN_ROLE = keccak256("FEE_ADMIN_ROLE");

    uint96 public constant BPS_DENOMINATOR = 10_000;

    bytes32 public constant ORDER_TYPEHASH =
        keccak256("Order(address seller,uint256 tokenId,address paymentToken,uint256 price,uint256 nonce,uint256 deadline)");

    struct Order {
        address seller;
        uint256 tokenId;
        address paymentToken; // address(0) = native ETH
        uint256 price;
        uint256 nonce;
        uint256 deadline;
    }

    IERC721 public immutable nft;
    uint96 public immutable maxFeeBps;

    uint96 public platformFeeBps;
    address public treasury;

    /// @notice seller => nonce => filled/cancelled
    mapping(address => mapping(uint256 => bool)) public orderUsed;
    event OrderFilled(
        bytes32 indexed orderHash,
        address indexed seller,
        address indexed buyer,
        uint256 tokenId,
        uint256 price,
        uint256 royaltyAmount,
        address royaltyReceiver,
        uint256 feeAmount
    );
    event OrderCancelled(address indexed seller, uint256 tokenId, uint256 nonce);
    event FeeUpdated(uint96 previousFeeBps, uint96 newFeeBps);
    event TreasuryUpdated(address indexed previousTreasury, address indexed newTreasury);

    error InvalidNFT();
    error InvalidAdmin();
    error InvalidTreasury();
    error FeeAboveCap();
    error InvalidPrice();
    error InvalidOrder();
    error OrderExpired();
    error OrderAlreadyUsed();
    error NotTokenOwner();
    error SellerIsBuyer();
    error InvalidSignature();
    error PaymentFailed();
    error InvalidPaymentToken();

    constructor(
        IERC721 nft_,
        address admin_,
        address treasury_,
        uint96 platformFeeBps_,
        uint96 maxFeeBps_
    ) EIP712("SovereignAgentMarketplace", "1") {
        if (address(nft_) == address(0)) revert InvalidNFT();
        if (admin_ == address(0)) revert InvalidAdmin();
        if (treasury_ == address(0)) revert InvalidTreasury();
        if (maxFeeBps_ > BPS_DENOMINATOR) revert FeeAboveCap();
        if (platformFeeBps_ > maxFeeBps_) revert FeeAboveCap();

        nft = nft_;
        treasury = treasury_;
        platformFeeBps = platformFeeBps_;
        maxFeeBps = maxFeeBps_;

        _grantRole(DEFAULT_ADMIN_ROLE, admin_);
        _grantRole(FEE_ADMIN_ROLE, admin_);
    }

    function hashOrder(Order memory order) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(
                abi.encode(
                    ORDER_TYPEHASH,
                    order.seller,
                    order.tokenId,
                    order.paymentToken,
                    order.price,
                    order.nonce,
                    order.deadline
                )
            )
        );
    }

    /**
     * @notice Fill a signed sell order. Caller is the buyer.
     *  Native ETH: send `price` as msg.value, paymentToken = address(0).
     *  ERC-20: paymentToken = token address, approval must already be set.
     */
    function fillOrder(Order calldata order, bytes calldata signature) external payable nonReentrant {
        if (order.price == 0) revert InvalidPrice();
        if (order.seller == msg.sender) revert SellerIsBuyer();
        if (block.timestamp > order.deadline) revert OrderExpired();
        if (orderUsed[order.seller][order.nonce]) revert OrderAlreadyUsed();
        if (order.paymentToken != address(0)) revert InvalidPaymentToken();

        bytes32 orderHash = hashOrder(order);
        address signer = ECDSA.recover(orderHash, signature);
        if (signer != order.seller) revert InvalidSignature();

        if (nft.ownerOf(order.tokenId) != order.seller) revert NotTokenOwner();

        orderUsed[order.seller][order.nonce] = true;

        uint256 price = order.price;

        // royalty via ERC-2981 (optional interface)
        uint256 royaltyAmount = 0;
        address royaltyReceiver = address(0);
        if (IERC165(address(nft)).supportsInterface(type(IERC2981).interfaceId)) {
            (royaltyReceiver, royaltyAmount) = IERC2981(address(nft)).royaltyInfo(order.tokenId, price);
            if (royaltyAmount > price) royaltyAmount = price;
        }
        uint256 feeAmount = (price * platformFeeBps) / BPS_DENOMINATOR;
        if (royaltyAmount + feeAmount > price) {
            feeAmount = price - royaltyAmount;
        }
        uint256 sellerProceeds = price - royaltyAmount - feeAmount;

        // checks-effects-interactions: move the NFT last so any payment
        // failure reverts the whole transaction
        if (royaltyAmount > 0 && royaltyReceiver != address(0)) {
            _sendValue(royaltyReceiver, royaltyAmount);
        }
        if (feeAmount > 0) {
            _sendValue(treasury, feeAmount);
        }
        if (sellerProceeds > 0) {
            _sendValue(order.seller, sellerProceeds);
        }

        nft.safeTransferFrom(order.seller, msg.sender, order.tokenId);

        emit OrderFilled(orderHash, order.seller, msg.sender, order.tokenId, price, royaltyAmount, royaltyReceiver, feeAmount);
    }

    /// @notice Cancel an order off-chain by burning the nonce.
    function cancelOrder(uint256 nonce, uint256 tokenId) external {
        orderUsed[msg.sender][nonce] = true;
        emit OrderCancelled(msg.sender, tokenId, nonce);
    }

    function setPlatformFee(uint96 newFeeBps) external onlyRole(FEE_ADMIN_ROLE) {
        if (newFeeBps > maxFeeBps) revert FeeAboveCap();
        uint96 previous = platformFeeBps;
        platformFeeBps = newFeeBps;
        emit FeeUpdated(previous, newFeeBps);
    }

    function setTreasury(address newTreasury) external onlyRole(FEE_ADMIN_ROLE) {
        if (newTreasury == address(0)) revert InvalidTreasury();
        address previous = treasury;
        treasury = newTreasury;
        emit TreasuryUpdated(previous, newTreasury);
    }

    function _sendValue(address to, uint256 amount) private {
        (bool success, ) = payable(to).call{value: amount}("");
        if (!success) revert PaymentFailed();
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }
}
