// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentIdentityNFT} from "../src/AgentIdentityNFT.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";

contract AgentIdentityNFTTest is Test {
    AgentIdentityNFT nft;

    address admin = address(0xA11CE);
    address minter = address(0xB0B);
    address creator = address(0xC0FFEE);
    address buyer = address(0xBEEF);
    address stranger = address(0xDEAD);

    function setUp() public {
        nft = new AgentIdentityNFT(
            "Sovereign Agents",
            "SOVAG",
            admin,
            minter,
            creator,
            500, // 5% default royalty
            1000, // 10% max royalty
            0 // uncapped supply
        );
    }

    function test_initialState() public {
        assertEq(nft.name(), "Sovereign Agents");
        assertEq(nft.symbol(), "SOVAG");
        assertEq(nft.nextTokenId(), 0);
        assertEq(nft.totalMinted(), 0);
        assertFalse(nft.mintingPaused());
        assertEq(nft.maxRoyaltyBps(), 1000);
        assertTrue(nft.hasRole(nft.MINTER_ROLE(), minter));
        assertTrue(nft.hasRole(nft.DEFAULT_ADMIN_ROLE(), admin));
        assertFalse(nft.hasRole(nft.MINTER_ROLE(), stranger));
    }

    function test_constructorRejectsBadArgs() public {
        vm.expectRevert(AgentIdentityNFT.InvalidAdmin.selector);
        new AgentIdentityNFT("N", "S", address(0), minter, creator, 0, 1000, 0);

        vm.expectRevert(AgentIdentityNFT.InvalidMinter.selector);
        new AgentIdentityNFT("N", "S", admin, address(0), creator, 0, 1000, 0);

        vm.expectRevert(AgentIdentityNFT.InvalidRoyaltyCap.selector);
        new AgentIdentityNFT("N", "S", admin, minter, creator, 0, 10001, 0);

        vm.expectRevert(AgentIdentityNFT.InvalidRoyalty.selector);
        new AgentIdentityNFT("N", "S", admin, minter, creator, 1001, 1000, 0);

        vm.expectRevert(AgentIdentityNFT.InvalidRoyaltyReceiver.selector);
        new AgentIdentityNFT("N", "S", admin, minter, address(0), 100, 1000, 0);
    }

    function test_mintOnlyByMinter() public {
        vm.prank(stranger);
        vm.expectRevert();
        nft.mint(buyer, "ipfs://meta/1", creator, 500);
    }

    function test_mintAssignsTokenIdURIAndRoyalty() public {
        vm.prank(minter);
        uint256 id = nft.mint(buyer, "ipfs://meta/1", creator, 500);
        assertEq(id, 0);
        assertEq(nft.ownerOf(0), buyer);
        assertEq(nft.tokenURI(0), "ipfs://meta/1");
        assertEq(nft.nextTokenId(), 1);
        assertEq(nft.totalMinted(), 1);

        (address receiver, uint256 amount) = nft.royaltyInfo(0, 10_000);
        assertEq(receiver, creator);
        assertEq(amount, 500);

        vm.prank(minter);
        uint256 id2 = nft.mint(buyer, "ipfs://meta/2", creator, 1000);
        assertEq(id2, 1);
        (address r2, uint256 a2) = nft.royaltyInfo(1, 10_000);
        assertEq(r2, creator);
        assertEq(a2, 1000);
    }

    function test_mintUsesDefaultRoyaltyWhenZero() public {
        vm.prank(minter);
        nft.mint(buyer, "ipfs://meta/3", address(0), 0);
        (address receiver, uint256 amount) = nft.royaltyInfo(0, 10_000);
        assertEq(receiver, creator);
        assertEq(amount, 500);
    }

    function test_mintRejectsBadInputs() public {
        vm.startPrank(minter);
        vm.expectRevert(AgentIdentityNFT.InvalidRecipient.selector);
        nft.mint(address(0), "ipfs://meta/1", creator, 0);

        vm.expectRevert(AgentIdentityNFT.EmptyURI.selector);
        nft.mint(buyer, "", creator, 0);

        vm.expectRevert(AgentIdentityNFT.InvalidRoyalty.selector);
        nft.mint(buyer, "ipfs://meta/1", creator, 1001);

        vm.expectRevert(AgentIdentityNFT.InvalidRoyaltyReceiver.selector);
        nft.mint(buyer, "ipfs://meta/1", address(0), 1);
        vm.stopPrank();
    }

    function test_mintRevertsWhenPaused() public {
        vm.prank(admin);
        nft.setMintingPaused(true);
        assertTrue(nft.mintingPaused());

        vm.prank(minter);
        vm.expectRevert(AgentIdentityNFT.MintingIsPaused.selector);
        nft.mint(buyer, "ipfs://meta/1", creator, 0);

        // Existing tokens keep working: transfer still possible
        vm.prank(admin);
        nft.setMintingPaused(false);
        vm.prank(minter);
        nft.mint(buyer, "ipfs://meta/1", creator, 0);
        vm.prank(buyer);
        nft.transferFrom(buyer, stranger, 0);
        assertEq(nft.ownerOf(0), stranger);
    }

    function test_onlyAdminCanPause() public {
        vm.prank(stranger);
        vm.expectRevert();
        nft.setMintingPaused(true);
    }

    function test_maxSupplyEnforced() public {
        AgentIdentityNFT capped = new AgentIdentityNFT("C", "C", admin, minter, creator, 0, 1000, 2);
        vm.startPrank(minter);
        capped.mint(buyer, "ipfs://m/1", creator, 0);
        capped.mint(buyer, "ipfs://m/2", creator, 0);
        vm.expectRevert(AgentIdentityNFT.MaxSupplyReached.selector);
        capped.mint(buyer, "ipfs://m/3", creator, 0);
        vm.stopPrank();
    }

    function test_supportsERC721ERC2981AndAccessControl() public {
        assertTrue(nft.supportsInterface(0x80ac58cd)); // ERC721
        assertTrue(nft.supportsInterface(0x2a55205a)); // ERC2981
        assertTrue(nft.supportsInterface(0x7965db0b)); // AccessControl
        assertTrue(nft.supportsInterface(type(IERC2981).interfaceId));
        assertTrue(nft.supportsInterface(type(IAccessControl).interfaceId));
    }

    function test_transferUpdatesOwnership() public {
        vm.prank(minter);
        nft.mint(buyer, "ipfs://meta/1", creator, 500);
        vm.prank(buyer);
        nft.safeTransferFrom(buyer, stranger, 0);
        assertEq(nft.ownerOf(0), stranger);
        // Royalty stays with the creator, not the new owner
        (address receiver, ) = nft.royaltyInfo(0, 10_000);
        assertEq(receiver, creator);
    }

    function test_approvalHandling() public {
        vm.prank(minter);
        nft.mint(buyer, "ipfs://meta/1", creator, 0);
        vm.prank(buyer);
        nft.approve(stranger, 0);
        assertEq(nft.getApproved(0), stranger);
        vm.prank(stranger);
        nft.transferFrom(buyer, stranger, 0);
        assertEq(nft.ownerOf(0), stranger);
    }

    function test_setDefaultRoyaltyCapsAndAccepts() public {
        vm.startPrank(admin);
        vm.expectRevert(AgentIdentityNFT.InvalidRoyalty.selector);
        nft.setDefaultRoyalty(creator, 1001);
        vm.expectRevert(AgentIdentityNFT.InvalidRoyaltyReceiver.selector);
        nft.setDefaultRoyalty(address(0), 100);
        nft.setDefaultRoyalty(creator, 1000);
        vm.stopPrank();
        (address r, uint256 a) = nft.royaltyInfo(123, 10_000);
        assertEq(r, creator);
        assertEq(a, 1000);
    }

    function test_mintOwnSelfService() public {
        vm.prank(stranger);
        uint256 tokenId = nft.mintOwn("ipfs://meta/self", creator, 300);
        assertEq(tokenId, 0);
        assertEq(nft.ownerOf(0), stranger);
        assertEq(nft.tokenURI(0), "ipfs://meta/self");
        (address r, uint256 a) = nft.royaltyInfo(0, 10_000);
        assertEq(r, creator);
        assertEq(a, 300);
    }

    function test_mintOwnRespectsPauseAndCaps() public {
        vm.prank(admin);
        nft.setMintingPaused(true);
        vm.prank(stranger);
        vm.expectRevert(AgentIdentityNFT.MintingIsPaused.selector);
        nft.mintOwn("ipfs://meta/self", creator, 300);

        vm.prank(admin);
        nft.setMintingPaused(false);
        vm.prank(stranger);
        vm.expectRevert(AgentIdentityNFT.InvalidRoyalty.selector);
        nft.mintOwn("ipfs://meta/self", creator, 1001);

        vm.prank(stranger);
        vm.expectRevert(AgentIdentityNFT.EmptyURI.selector);
        nft.mintOwn("", creator, 0);
    }

    function test_setTokenMetadataByOwnerOrMinterOnly() public {
        vm.prank(stranger);
        uint256 tokenId = nft.mintOwn("ipfs://meta/a", creator, 0);

        vm.prank(buyer);
        vm.expectRevert(AgentIdentityNFT.NotAuthorized.selector);
        nft.setTokenMetadata(tokenId, "ipfs://meta/b");

        vm.prank(stranger);
        nft.setTokenMetadata(tokenId, "ipfs://meta/b");
        assertEq(nft.tokenURI(tokenId), "ipfs://meta/b");

        vm.prank(minter);
        nft.setTokenMetadata(tokenId, "ipfs://meta/c");
        assertEq(nft.tokenURI(tokenId), "ipfs://meta/c");

        vm.prank(stranger);
        vm.expectRevert(AgentIdentityNFT.EmptyURI.selector);
        nft.setTokenMetadata(tokenId, "");
    }

    function test_setTokenMetadataUnknownTokenReverts() public {
        vm.prank(minter);
        vm.expectRevert();
        nft.setTokenMetadata(999, "ipfs://meta/x");
    }

    function testFuzz_royaltyWithinCap(uint96 bps, uint256 salePrice) public {
        bps = uint96(bound(bps, 0, 1000));
        salePrice = bound(salePrice, 0, 1e30);
        vm.prank(minter);
        nft.mint(buyer, "ipfs://meta/fuzz", creator, bps);
        (address receiver, uint256 amount) = nft.royaltyInfo(0, salePrice);
        if (bps == 0) {
            // falls back to default 500 bps
            assertEq(receiver, creator);
            assertEq(amount, (salePrice * 500) / 10_000);
        } else {
            assertEq(receiver, creator);
            assertEq(amount, (salePrice * bps) / 10_000);
        }
        assertLe(amount, salePrice);
    }

    function testFuzz_royaltyAboveCapReverts(uint96 bps) public {
        vm.assume(bps > 1000);
        vm.prank(minter);
        vm.expectRevert(AgentIdentityNFT.InvalidRoyalty.selector);
        nft.mint(buyer, "ipfs://meta/fuzz", creator, bps);
    }
}
