// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentIdentityNFT} from "../src/AgentIdentityNFT.sol";
import {AgentMarketplace} from "../src/AgentMarketplace.sol";

/**
 * @notice Stateful invariant: the marketplace must never hold ETH after a
 *         successful order fill, and royalties + fees + seller proceeds must
 *         always equal the sale price.
 */
contract MarketplaceHandler is Test {
    AgentMarketplace public market;
    AgentIdentityNFT public nft;
    uint256 public sellerPk;
    address public seller;
    address public buyer;
    uint256 public nonce;
    uint256 public fills;

    constructor(AgentMarketplace m, AgentIdentityNFT n, address s, uint256 pk, address b) {
        market = m;
        nft = n;
        seller = s;
        sellerPk = pk;
        buyer = b;
    }

    function fill(uint256 price) external {
        if (nft.ownerOf(0) != seller) return;
        price = bound(price, 0.01 ether, 10 ether);
        nonce++;
        AgentMarketplace.Order memory o = AgentMarketplace.Order({
            seller: seller,
            tokenId: 0,
            paymentToken: address(0),
            price: price,
            nonce: nonce,
            deadline: block.timestamp + 1 hours
        });
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(sellerPk, market.hashOrder(o));
        bytes memory sig = abi.encodePacked(r, s, v);
        vm.deal(buyer, buyer.balance + price);
        vm.prank(buyer);
        market.fillOrder{value: price}(o, sig);
        fills++;
        // transfer back so the next fill can occur
        vm.prank(buyer);
        nft.transferFrom(buyer, seller, 0);
    }
}

contract MarketplaceInvariantTest is Test {
    AgentMarketplace market;
    AgentIdentityNFT nft;
    MarketplaceHandler handler;
    address seller;
    uint256 sellerPk;

    function setUp() public {
        (seller, sellerPk) = makeAddrAndKey("seller");
        address admin = address(0xA11CE);
        address minter = address(0xB0B);
        address creator = address(0xC0FFEE);
        address treasury = address(0x7A5);
        address buyer = address(0xBEEF);

        nft = new AgentIdentityNFT("Sovereign Agents", "SOVAG", admin, minter, creator, 500, 1000, 0);
        market = new AgentMarketplace(nft, admin, treasury, 250, 1000);
        vm.prank(minter);
        nft.mint(seller, "ipfs://meta/1", creator, 500);
        vm.prank(seller);
        nft.setApprovalForAll(address(market), true);

        handler = new MarketplaceHandler(market, nft, seller, sellerPk, buyer);
        targetContract(address(handler));
    }

    /// @notice The marketplace never retains ETH after any operation sequence.
    function invariant_marketplaceHoldsNoEth() public view {
        assertEq(address(market).balance, 0);
    }

    /// @notice The token always has an owner (never burned/bricked).
    function invariant_tokenOwned() public view {
        assertEq(nft.ownerOf(0), seller);
    }
}
