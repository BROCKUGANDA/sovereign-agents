// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentIdentityNFT} from "../src/AgentIdentityNFT.sol";
import {AgentAuction} from "../src/AgentAuction.sol";

contract AgentAuctionTest is Test {
    AgentIdentityNFT nft;
    AgentAuction auction;

    address admin = address(0xA11CE);
    address minter = address(0xB0B);
    address creator = address(0xC0FFEE);
    address seller = address(0x5E11);
    address bidderA = address(0xAAA);
    address bidderB = address(0xBBB);
    address treasury = address(0x7A5);

    uint256 constant ROYALTY_BPS = 500;
    uint256 constant FEE_BPS = 250;

    function setUp() public {
        nft = new AgentIdentityNFT("Sovereign Agents", "SOVAG", admin, minter, creator, uint96(ROYALTY_BPS), 1000, 0);
        auction = new AgentAuction(nft, admin, treasury, uint96(FEE_BPS), 1000);
        vm.prank(minter);
        nft.mint(seller, "ipfs://meta/1", creator, uint96(ROYALTY_BPS));
        vm.prank(minter);
        nft.mint(seller, "ipfs://meta/2", creator, uint96(ROYALTY_BPS));
        vm.prank(seller);
        nft.setApprovalForAll(address(auction), true);
        vm.deal(bidderA, 100 ether);
        vm.deal(bidderB, 100 ether);
    }

    function test_createAuctionRequiresOwnerAndValidParams() public {
        vm.prank(bidderA);
        vm.expectRevert(AgentAuction.NotTokenOwner.selector);
        auction.createAuction(0, 1 ether, 1 hours);

        vm.prank(seller);
        vm.expectRevert(AgentAuction.InvalidPrice.selector);
        auction.createAuction(0, 0, 1 hours);

        vm.prank(seller);
        vm.expectRevert(AgentAuction.InvalidDuration.selector);
        auction.createAuction(0, 1 ether, 1 minutes);

        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        assertEq(id, 1);
    }

    function test_fullAuctionLifecycleSettlesParties() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);

        vm.prank(bidderA);
        auction.placeBid{value: 1 ether}(id);

        vm.prank(bidderB);
        auction.placeBid{value: 1.1 ether}(id);

        // A got refunded
        assertEq(bidderA.balance, 100 ether);

        vm.warp(block.timestamp + 1 hours + 1);
        uint256 creatorBefore = creator.balance;
        uint256 treasuryBefore = treasury.balance;
        uint256 sellerBefore = seller.balance;
        auction.settleAuction(id);

        uint256 royalty = (1.1 ether * ROYALTY_BPS) / 10_000;
        uint256 fee = (1.1 ether * FEE_BPS) / 10_000;
        assertEq(creator.balance - creatorBefore, royalty);
        assertEq(treasury.balance - treasuryBefore, fee);
        assertEq(seller.balance - sellerBefore, 1.1 ether - royalty - fee);
        assertEq(nft.ownerOf(0), bidderB);
    }

    function test_bidBelowReserveReverts() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        vm.prank(bidderA);
        vm.expectRevert(AgentAuction.BidTooLow.selector);
        auction.placeBid{value: 0.99 ether}(id);
    }

    function test_bidBelowIncrementReverts() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        vm.prank(bidderA);
        auction.placeBid{value: 1 ether}(id);
        vm.prank(bidderB);
        vm.expectRevert(AgentAuction.BidTooLow.selector);
        auction.placeBid{value: 1.04 ether}(id); // needs >= 1.05
        vm.prank(bidderB);
        auction.placeBid{value: 1.05 ether}(id);
    }

    function test_sellerCannotBid() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        vm.deal(seller, 10 ether);
        vm.prank(seller);
        vm.expectRevert(AgentAuction.SellerCannotBid.selector);
        auction.placeBid{value: 1 ether}(id);
    }

    function test_cannotBidAfterEnd() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        vm.warp(block.timestamp + 1 hours);
        vm.prank(bidderA);
        vm.expectRevert(AgentAuction.AuctionEnded.selector);
        auction.placeBid{value: 1 ether}(id);
    }

    function test_cannotSettleBeforeEnd() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        vm.prank(bidderA);
        auction.placeBid{value: 1 ether}(id);
        vm.expectRevert(AgentAuction.AuctionNotEnded.selector);
        auction.settleAuction(id);
    }

    function test_cannotSettleWithoutBids() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        vm.warp(block.timestamp + 1 hours + 1);
        vm.expectRevert(AgentAuction.NoBids.selector);
        auction.settleAuction(id);
    }

    function test_cannotSettleTwice() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        vm.prank(bidderA);
        auction.placeBid{value: 1 ether}(id);
        vm.warp(block.timestamp + 1 hours + 1);
        auction.settleAuction(id);
        vm.expectRevert(AgentAuction.AuctionAlreadySettled.selector);
        auction.settleAuction(id);
    }

    function test_cancelOnlyWithoutBids() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        vm.prank(bidderA);
        vm.expectRevert(AgentAuction.NotSeller.selector);
        auction.cancelAuction(id);
        vm.prank(seller);
        auction.cancelAuction(id);
        vm.prank(bidderA);
        vm.expectRevert(AgentAuction.AuctionIsCancelled.selector);
        auction.placeBid{value: 1 ether}(id);
    }

    function test_cannotCancelWithBids() public {
        vm.prank(seller);
        uint256 id = auction.createAuction(0, 1 ether, 1 hours);
        vm.prank(bidderA);
        auction.placeBid{value: 1 ether}(id);
        vm.prank(seller);
        vm.expectRevert(AgentAuction.BidTooLow.selector);
        auction.cancelAuction(id);
    }

    function test_onlyFeeAdminCanChangeFee() public {
        vm.prank(bidderA);
        vm.expectRevert();
        auction.setPlatformFee(100);
        vm.prank(admin);
        auction.setPlatformFee(100);
        assertEq(auction.platformFeeBps(), 100);
    }
}
