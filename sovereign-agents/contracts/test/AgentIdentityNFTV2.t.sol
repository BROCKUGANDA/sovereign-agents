// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentIdentityNFTV2} from "../src/AgentIdentityNFTV2.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";

contract AgentIdentityNFTV2Test is Test {
    AgentIdentityNFTV2 nft;

    address admin = address(0xA11CE);
    uint256 signerPk = 0xB0B;
    address signer = vm.addr(signerPk);
    address creator = address(0xC0FFEE);
    address buyer = address(0xBEEF);
    address buyer2 = address(0xCAFE);
    address stranger = address(0xDEAD);

    bytes32 constant COLLECTION = keccak256("collection-1");
    bytes32 constant AGENT_A = keccak256("agent-a");
    bytes32 constant AGENT_B = keccak256("agent-b");

    function setUp() public {
        vm.warp(10_000);
        nft = new AgentIdentityNFTV2(
            "Sovereign Agents",
            "SOVAG",
            admin,
            signer,
            creator,
            500,
            1000,
            0
        );
    }

    function _voucher(uint8 tier, uint32 edition, uint32 supplyCap, uint32 collectionCap, uint256 nonce) internal view returns (AgentIdentityNFTV2.MintVoucher memory) {
        return AgentIdentityNFTV2.MintVoucher({
            recipient: buyer,
            agentIdHash: AGENT_A,
            collectionIdHash: COLLECTION,
            tier: tier,
            edition: edition,
            supplyCap: supplyCap,
            collectionSupplyCap: collectionCap,
            deadline: block.timestamp + 1 hours,
            nonce: nonce
        });
    }

    function _sign(uint256 pk, AgentIdentityNFTV2.MintVoucher memory v) internal view returns (bytes memory) {
        bytes32 digest = nft.hashVoucher(v);
        (uint8 v_, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v_);
    }

    function _mint(AgentIdentityNFTV2.MintVoucher memory v) internal returns (uint256) {
        bytes memory sig = _sign(signerPk, v);
        vm.prank(v.recipient);
        return nft.mintWithVoucher(v, sig, "ipfs://meta/1", creator, 500);
    }

    function test_validVoucherMintsAndRecordsGenesisFields() public {
        AgentIdentityNFTV2.MintVoucher memory v = _voucher(2, 1, 500, 1000, 1);
        uint256 tokenId = _mint(v);
        assertEq(tokenId, 0);
        assertEq(nft.ownerOf(0), buyer);
        assertEq(nft.tokenURI(0), "ipfs://meta/1");
        assertEq(nft.agentIdHashOf(0), AGENT_A);
        assertEq(nft.collectionOf(0), COLLECTION);
        assertEq(nft.tierOf(0), 2);
        assertEq(nft.editionOf(0), 1);
        assertEq(nft.tierMinted(COLLECTION, 2), 1);
        assertEq(nft.collectionMinted(COLLECTION), 1);
        assertEq(nft.totalMinted(), 1);

        (address receiver, uint256 amount) = IERC2981(address(nft)).royaltyInfo(0, 10_000);
        assertEq(receiver, creator);
        assertEq(amount, 500);
    }

    function test_forgedTierOrCallerCannotMint() public {
        // Stranger cannot submit a voucher addressed to the buyer.
        AgentIdentityNFTV2.MintVoucher memory v = _voucher(4, 1, 1, 1, 1);
        bytes memory sig = _sign(signerPk, v);
        vm.prank(stranger);
        vm.expectRevert(AgentIdentityNFTV2.RecipientMismatch.selector);
        nft.mintWithVoucher(v, sig, "ipfs://meta/1", creator, 500);

        // A voucher signed by anyone other than the voucher signer is rejected.
        AgentIdentityNFTV2.MintVoucher memory evil = _voucher(4, 2, 1, 1, 2);
        bytes memory badSig = _sign(0xBAD, evil);
        vm.prank(buyer);
        vm.expectRevert(AgentIdentityNFTV2.InvalidSignature.selector);
        nft.mintWithVoucher(evil, badSig, "ipfs://meta/1", creator, 500);
    }

    function test_voucherReplayAndExpiryAreRejected() public {
        AgentIdentityNFTV2.MintVoucher memory v = _voucher(0, 1, 0, 0, 77);
        _mint(v);
        bytes memory sig = _sign(signerPk, v);
        vm.prank(buyer);
        vm.expectRevert(AgentIdentityNFTV2.VoucherAlreadyUsed.selector);
        nft.mintWithVoucher(v, sig, "ipfs://meta/1", creator, 500);

        AgentIdentityNFTV2.MintVoucher memory expired = _voucher(0, 2, 0, 0, 78);
        expired.deadline = block.timestamp - 1;
        bytes memory sig2 = _sign(signerPk, expired);
        vm.prank(buyer);
        vm.expectRevert(AgentIdentityNFTV2.VoucherExpired.selector);
        nft.mintWithVoucher(expired, sig2, "ipfs://meta/1", creator, 500);
    }

    function test_tierSupplyCapIsEnforcedOnChain() public {
        _mint(_voucher(2, 1, 1, 0, 1));
        AgentIdentityNFTV2.MintVoucher memory second = _voucher(2, 2, 1, 0, 2);
        second.agentIdHash = AGENT_B;
        bytes memory sig = _sign(signerPk, second);
        vm.prank(buyer);
        vm.expectRevert(AgentIdentityNFTV2.TierSupplyExhausted.selector);
        nft.mintWithVoucher(second, sig, "ipfs://meta/2", creator, 500);
    }

    function test_collectionSupplyCapIsEnforcedOnChain() public {
        _mint(_voucher(0, 1, 0, 1, 1));
        // A different tier and edition cannot bypass the collection cap.
        AgentIdentityNFTV2.MintVoucher memory second = _voucher(1, 2, 0, 1, 2);
        second.recipient = buyer2;
        bytes memory sig = _sign(signerPk, second);
        vm.prank(buyer2);
        vm.expectRevert(AgentIdentityNFTV2.CollectionSupplyExhausted.selector);
        nft.mintWithVoucher(second, sig, "ipfs://meta/2", creator, 500);
    }

    function test_editionCannotBeReusedEvenAcrossTiers() public {
        _mint(_voucher(0, 5, 0, 0, 1));
        AgentIdentityNFTV2.MintVoucher memory second = _voucher(1, 5, 0, 0, 2);
        second.agentIdHash = AGENT_B;
        bytes memory sig = _sign(signerPk, second);
        vm.prank(buyer);
        vm.expectRevert(AgentIdentityNFTV2.EditionAlreadyUsed.selector);
        nft.mintWithVoucher(second, sig, "ipfs://meta/2", creator, 500);
    }

    function test_invalidTierAndRoyaltyAndPausedAreRejected() public {
        AgentIdentityNFTV2.MintVoucher memory badTier = _voucher(5, 1, 0, 0, 1);
        bytes memory sig = _sign(signerPk, badTier);
        vm.prank(buyer);
        vm.expectRevert(AgentIdentityNFTV2.InvalidTier.selector);
        nft.mintWithVoucher(badTier, sig, "ipfs://meta/1", creator, 500);

        AgentIdentityNFTV2.MintVoucher memory okVoucher = _voucher(0, 2, 0, 0, 2);
        bytes memory okSig = _sign(signerPk, okVoucher);
        vm.prank(buyer);
        vm.expectRevert(AgentIdentityNFTV2.InvalidRoyalty.selector);
        nft.mintWithVoucher(okVoucher, okSig, "ipfs://meta/1", creator, 1001);

        vm.prank(admin);
        nft.setMintingPaused(true);
        vm.prank(buyer);
        vm.expectRevert(AgentIdentityNFTV2.MintingIsPaused.selector);
        nft.mintWithVoucher(okVoucher, okSig, "ipfs://meta/1", creator, 500);
    }

    function test_onlySignerRoleCanBeGrantedAndNoUnrestrictedMintExists() public {
        assertTrue(nft.hasRole(nft.VOUCHER_SIGNER_ROLE(), signer));
        assertTrue(nft.hasRole(nft.DEFAULT_ADMIN_ROLE(), admin));
        assertTrue(IAccessControl(address(nft)).hasRole(nft.VOUCHER_SIGNER_ROLE(), signer));
        // The legacy self-service selector must not exist on V2.
        (bool ok, ) = address(nft).call(abi.encodeWithSignature("mintOwn(string,address,uint96)", "ipfs://x", creator, 0));
        assertFalse(ok);
        (bool ok2, ) = address(nft).call(abi.encodeWithSignature("mint(address,string,address,uint96)", buyer, "ipfs://x", creator, 0));
        assertFalse(ok2);
    }
}
