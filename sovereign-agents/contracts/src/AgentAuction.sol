// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title AgentAuction
 * @notice English auction for AgentIdentityNFT tokens. Bids are held in
 *  escrow by the contract; outbid bidders are refunded on the next bid.
 *  On finalize, ERC-2981 royalties and the platform fee are paid and the
 *  NFT transfers to the winner atomically.
 */
contract AgentAuction is ReentrancyGuard, AccessControl {
    bytes32 public constant FEE_ADMIN_ROLE = keccak256("FEE_ADMIN_ROLE");
    uint96 public constant BPS_DENOMINATOR = 10_000;

    struct Auction {
        address seller;
        uint256 tokenId;
        uint256 reservePrice;
        uint256 highestBid;
        address highestBidder;
        uint64 endsAt;
        bool settled;
        bool cancelled;
    }

    IERC721 public immutable nft;
    uint96 public immutable maxFeeBps;
    uint96 public platformFeeBps;
    address public treasury;

    uint256 public nextAuctionId;
    mapping(uint256 => Auction) public auctions;

    event AuctionCreated(uint256 indexed auctionId, address indexed seller, uint256 indexed tokenId, uint256 reservePrice, uint64 endsAt);
    event BidPlaced(uint256 indexed auctionId, address indexed bidder, uint256 amount);
    event AuctionCancelled(uint256 indexed auctionId);
    event AuctionSettled(uint256 indexed auctionId, address indexed winner, uint256 amount, uint256 royaltyAmount, uint256 feeAmount);
    event FeeUpdated(uint96 previousFeeBps, uint96 newFeeBps);
    event TreasuryUpdated(address indexed previousTreasury, address indexed newTreasury);

    error InvalidNFT();
    error InvalidAdmin();
    error InvalidTreasury();
    error FeeAboveCap();
    error InvalidPrice();
    error InvalidDuration();
    error NotTokenOwner();
    error AuctionNotFound();
    error AuctionEnded();
    error AuctionNotEnded();
    error AuctionAlreadySettled();
    error BidTooLow();
    error SellerCannotBid();
    error NotSeller();
    error AuctionIsCancelled();
    error TransferFailed();
    error NoBids();

    constructor(IERC721 nft_, address admin_, address treasury_, uint96 platformFeeBps_, uint96 maxFeeBps_) {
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

    function createAuction(uint256 tokenId, uint256 reservePrice, uint64 duration) external returns (uint256 auctionId) {
        if (reservePrice == 0) revert InvalidPrice();
        if (duration < 5 minutes) revert InvalidDuration();
        if (nft.ownerOf(tokenId) != msg.sender) revert NotTokenOwner();
        auctionId = ++nextAuctionId;
        auctions[auctionId] = Auction({
            seller: msg.sender,
            tokenId: tokenId,
            reservePrice: reservePrice,
            highestBid: 0,
            highestBidder: address(0),
            endsAt: uint64(block.timestamp) + duration,
            settled: false,
            cancelled: false
        });
        emit AuctionCreated(auctionId, msg.sender, tokenId, reservePrice, auctions[auctionId].endsAt);
    }

    function placeBid(uint256 auctionId) external payable nonReentrant {
        Auction storage a = auctions[auctionId];
        if (a.seller == address(0)) revert AuctionNotFound();
        if (a.cancelled) revert AuctionIsCancelled();
        if (a.settled) revert AuctionAlreadySettled();
        if (block.timestamp >= a.endsAt) revert AuctionEnded();
        if (msg.sender == a.seller) revert SellerCannotBid();

        uint256 minimum = a.highestBid == 0 ? a.reservePrice : (a.highestBid * 105) / 100; // +5% increment
        if (msg.value < minimum) revert BidTooLow();

        address previousBidder = a.highestBidder;
        uint256 previousBid = a.highestBid;
        a.highestBid = msg.value;
        a.highestBidder = msg.sender;

        if (previousBidder != address(0)) {
            (bool ok, ) = payable(previousBidder).call{value: previousBid}("");
            if (!ok) revert TransferFailed();
        }
        emit BidPlaced(auctionId, msg.sender, msg.value);
    }

    function cancelAuction(uint256 auctionId) external {
        Auction storage a = auctions[auctionId];
        if (a.seller == address(0)) revert AuctionNotFound();
        if (a.seller != msg.sender) revert NotSeller();
        if (a.settled) revert AuctionAlreadySettled();
        if (a.highestBid > 0) revert BidTooLow(); // cannot cancel once bids exist
        a.cancelled = true;
        emit AuctionCancelled(auctionId);
    }

    function settleAuction(uint256 auctionId) external nonReentrant {
        Auction storage a = auctions[auctionId];
        if (a.seller == address(0)) revert AuctionNotFound();
        if (a.cancelled) revert AuctionIsCancelled();
        if (a.settled) revert AuctionAlreadySettled();
        if (block.timestamp < a.endsAt) revert AuctionNotEnded();
        if (a.highestBidder == address(0)) revert NoBids();

        a.settled = true;
        uint256 price = a.highestBid;

        uint256 royaltyAmount = 0;
        address royaltyReceiver = address(0);
        if (IERC165(address(nft)).supportsInterface(type(IERC2981).interfaceId)) {
            (royaltyReceiver, royaltyAmount) = IERC2981(address(nft)).royaltyInfo(a.tokenId, price);
            if (royaltyAmount > price) royaltyAmount = price;
        }
        uint256 feeAmount = (price * platformFeeBps) / BPS_DENOMINATOR;
        if (royaltyAmount + feeAmount > price) feeAmount = price - royaltyAmount;
        uint256 sellerProceeds = price - royaltyAmount - feeAmount;

        if (royaltyAmount > 0 && royaltyReceiver != address(0)) {
            (bool ok1, ) = payable(royaltyReceiver).call{value: royaltyAmount}("");
            if (!ok1) revert TransferFailed();
        }
        if (feeAmount > 0) {
            (bool ok2, ) = payable(treasury).call{value: feeAmount}("");
            if (!ok2) revert TransferFailed();
        }
        if (sellerProceeds > 0) {
            (bool ok3, ) = payable(a.seller).call{value: sellerProceeds}("");
            if (!ok3) revert TransferFailed();
        }

        nft.safeTransferFrom(a.seller, a.highestBidder, a.tokenId);
        emit AuctionSettled(auctionId, a.highestBidder, price, royaltyAmount, feeAmount);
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
}
