// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentAssetCollection} from "../src/AgentAssetCollection.sol";

contract AgentAssetCollectionTest is Test {
    AgentAssetCollection col;

    address admin = address(0xA11CE);
    address minter = address(0xB0B);
    address creator = address(0xC0FFEE);
    address holder = address(0xBEEF);
    address stranger = address(0xDEAD);

    function setUp() public {
        col = new AgentAssetCollection("https://api.aiazimara.com/api/metadata/{id}.json", admin, minter, 1000);
    }

    function test_createEditionMintsAndStoresAttributes() public {
        vm.prank(minter);
        uint256 id = col.createEdition(10, "ipfs://gear/visor", "sentinel,oracle", holder, creator, 500, 3);
        assertEq(id, 0);
        assertEq(col.balanceOf(holder, 0), 3);
        assertEq(col.totalSupply(0), 3);
        assertEq(col.uri(0), "ipfs://gear/visor");
        assertEq(col.editionMaxSupply(0), 10);
        assertEq(col.editionCompatibility(0), "sentinel,oracle");
        (address receiver, uint256 amount) = col.royaltyInfo(0, 10_000);
        assertEq(receiver, creator);
        assertEq(amount, 500);
        assertEq(col.uri(999), "https://api.aiazimara.com/api/metadata/{id}.json");
    }

    function test_onlyMinterCanCreate() public {
        vm.prank(stranger);
        vm.expectRevert();
        col.createEdition(10, "ipfs://x", "all", holder, creator, 0, 1);
    }

    function test_maxSupplyEnforcedOnCreate() public {
        vm.prank(minter);
        vm.expectRevert(AgentAssetCollection.MaxSupplyExceeded.selector);
        col.createEdition(2, "ipfs://x", "all", holder, creator, 0, 3);
    }

    function test_maxSupplyEnforcedOnMintEdition() public {
        vm.prank(minter);
        col.createEdition(5, "ipfs://x", "all", holder, creator, 0, 3);
        vm.prank(minter);
        col.mintEdition(0, holder, 2);
        assertEq(col.totalSupply(0), 5);
        vm.prank(minter);
        vm.expectRevert(AgentAssetCollection.MaxSupplyExceeded.selector);
        col.mintEdition(0, holder, 1);
    }

    function test_uncappedEditionMintsFreely() public {
        vm.prank(minter);
        col.createEdition(0, "ipfs://x", "all", holder, creator, 0, 1);
        vm.prank(minter);
        col.mintEdition(0, holder, 1_000_000);
        assertEq(col.balanceOf(holder, 0), 1_000_001);
    }

    function test_mintUnknownEditionReverts() public {
        vm.prank(minter);
        vm.expectRevert(AgentAssetCollection.UnknownEdition.selector);
        col.mintEdition(42, holder, 1);
    }

    function test_pausedBlocksMinting() public {
        vm.prank(admin);
        col.setMintingPaused(true);
        vm.prank(minter);
        vm.expectRevert(AgentAssetCollection.MintingIsPaused.selector);
        col.createEdition(10, "ipfs://x", "all", holder, creator, 0, 1);
    }

    function test_royaltyCapEnforced() public {
        vm.prank(minter);
        vm.expectRevert(AgentAssetCollection.InvalidRoyalty.selector);
        col.createEdition(10, "ipfs://x", "all", holder, creator, 1001, 1);
    }

    function test_batchTransferWorks() public {
        vm.startPrank(minter);
        col.createEdition(10, "ipfs://x0", "all", holder, creator, 0, 5);
        col.createEdition(10, "ipfs://x1", "all", holder, creator, 0, 5);
        vm.stopPrank();
        vm.prank(holder);
        col.safeBatchTransferFrom(holder, stranger, _ids(), _amounts(), "");
        assertEq(col.balanceOf(stranger, 0), 2);
        assertEq(col.balanceOf(stranger, 1), 3);
        assertEq(col.balanceOf(holder, 0), 3);
        assertEq(col.balanceOf(holder, 1), 2);
    }

    function _ids() internal pure returns (uint256[] memory ids) {
        ids = new uint256[](2);
        ids[0] = 0;
        ids[1] = 1;
    }

    function _amounts() internal pure returns (uint256[] memory amounts) {
        amounts = new uint256[](2);
        amounts[0] = 2;
        amounts[1] = 3;
    }

    function test_supportsInterfaces() public {
        assertTrue(col.supportsInterface(0xd9b67a26)); // ERC1155
        assertTrue(col.supportsInterface(0x2a55205a)); // ERC2981
    }
}
