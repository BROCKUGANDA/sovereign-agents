// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentIdentityNFT} from "../src/AgentIdentityNFT.sol";
import {AgentLicenseRegistry} from "../src/AgentLicenseRegistry.sol";
import {AgentDelegationRegistry} from "../src/AgentDelegationRegistry.sol";
import {PlatformFeeManager} from "../src/PlatformFeeManager.sol";

contract RegistriesTest is Test {
    AgentIdentityNFT nft;
    AgentLicenseRegistry licenses;
    AgentDelegationRegistry delegations;
    PlatformFeeManager fees;

    address admin = address(0xA11CE);
    address minter = address(0xB0B);
    address creator = address(0xC0FFEE);
    address owner = address(0x0A11);
    address licensee = address(0xBEEF);
    address operator = address(0x0BE7);
    address stranger = address(0xDEAD);
    address treasury = address(0x7A5);

    function setUp() public {
        nft = new AgentIdentityNFT("Sovereign Agents", "SOVAG", admin, minter, creator, 500, 1000, 0);
        licenses = new AgentLicenseRegistry(admin, address(nft));
        delegations = new AgentDelegationRegistry(admin, address(nft));
        fees = new PlatformFeeManager(admin, treasury, 250, 1000, 48 hours);
        vm.prank(minter);
        nft.mint(owner, "ipfs://meta/1", creator, 500);
    }

    // ---------------- Licensing ----------------

    function test_issueLicenseByOwner() public {
        vm.prank(owner);
        uint256 id = licenses.issueLicense(
            0,
            licensee,
            AgentLicenseRegistry.LicenseType.COMMERCIAL,
            "worldwide, perpetual",
            uint64(block.timestamp) + 365 days
        );
        assertEq(id, 1);
        (uint256 tokenId, address issuer, address lic, AgentLicenseRegistry.LicenseType lt, string memory scope, uint64 issuedAt, uint64 expiresAt, bool revoked) =
            licenses.licenses(1);
        assertEq(tokenId, 0);
        assertEq(issuer, owner);
        assertEq(lic, licensee);
        assertEq(uint256(lt), uint256(AgentLicenseRegistry.LicenseType.COMMERCIAL));
        assertEq(scope, "worldwide, perpetual");
        assertEq(issuedAt, uint64(block.timestamp));
        assertEq(expiresAt, uint64(block.timestamp) + 365 days);
        assertFalse(revoked);
        assertTrue(licenses.isLicensed(0, licensee, AgentLicenseRegistry.LicenseType.COMMERCIAL));
        assertFalse(licenses.isLicensed(0, licensee, AgentLicenseRegistry.LicenseType.GAME));
        assertFalse(licenses.isLicensed(0, stranger, AgentLicenseRegistry.LicenseType.COMMERCIAL));
    }

    function test_issueLicenseNonOwnerReverts() public {
        vm.prank(stranger);
        vm.expectRevert(AgentLicenseRegistry.NotOwner.selector);
        licenses.issueLicense(0, licensee, AgentLicenseRegistry.LicenseType.PERSONAL, "x", uint64(block.timestamp) + 1 days);
    }

    function test_issueLicenseValidation() public {
        vm.startPrank(owner);
        vm.expectRevert(AgentLicenseRegistry.InvalidAddress.selector);
        licenses.issueLicense(0, address(0), AgentLicenseRegistry.LicenseType.PERSONAL, "x", uint64(block.timestamp) + 1 days);
        vm.expectRevert(AgentLicenseRegistry.InvalidExpiry.selector);
        licenses.issueLicense(0, licensee, AgentLicenseRegistry.LicenseType.PERSONAL, "x", uint64(block.timestamp));
        vm.expectRevert(AgentLicenseRegistry.EmptyScope.selector);
        licenses.issueLicense(0, licensee, AgentLicenseRegistry.LicenseType.PERSONAL, "", uint64(block.timestamp) + 1 days);
        vm.stopPrank();
    }

    function test_exclusiveLicenseConflict() public {
        vm.startPrank(owner);
        licenses.issueLicense(0, licensee, AgentLicenseRegistry.LicenseType.EXCLUSIVE, "exclusive", uint64(block.timestamp) + 30 days);
        vm.expectRevert(AgentLicenseRegistry.ExclusiveConflict.selector);
        licenses.issueLicense(0, stranger, AgentLicenseRegistry.LicenseType.EXCLUSIVE, "exclusive2", uint64(block.timestamp) + 30 days);
        vm.stopPrank();
    }

    function test_revokeLicenseOnlyIssuerAndExpiresNaturally() public {
        vm.prank(owner);
        uint256 id = licenses.issueLicense(0, licensee, AgentLicenseRegistry.LicenseType.DEVELOPER, "sdk", uint64(block.timestamp) + 10 days);
        vm.prank(stranger);
        vm.expectRevert(AgentLicenseRegistry.NotIssuer.selector);
        licenses.revokeLicense(id);
        vm.prank(owner);
        licenses.revokeLicense(id);
        assertFalse(licenses.isLicensed(0, licensee, AgentLicenseRegistry.LicenseType.DEVELOPER));
        vm.prank(owner);
        vm.expectRevert(AgentLicenseRegistry.AlreadyRevoked.selector);
        licenses.revokeLicense(id);

        vm.prank(owner);
        uint256 id2 = licenses.issueLicense(0, licensee, AgentLicenseRegistry.LicenseType.MEDIA, "media", uint64(block.timestamp) + 10 days);
        assertTrue(licenses.isLicensed(0, licensee, AgentLicenseRegistry.LicenseType.MEDIA));
        vm.warp(block.timestamp + 10 days + 1);
        assertFalse(licenses.isLicensed(0, licensee, AgentLicenseRegistry.LicenseType.MEDIA));
        assertEq(id2, 2);
    }

    function test_licenseDoesNotTransferOwnership() public {
        vm.prank(owner);
        licenses.issueLicense(0, licensee, AgentLicenseRegistry.LicenseType.EXCLUSIVE, "exclusive", uint64(block.timestamp) + 30 days);
        assertEq(nft.ownerOf(0), owner);
    }

    function test_licenseRegistrarCanIssue() public {
        vm.prank(admin);
        licenses.issueLicense(0, licensee, AgentLicenseRegistry.LicenseType.GAME, "game", uint64(block.timestamp) + 30 days);
        assertTrue(licenses.isLicensed(0, licensee, AgentLicenseRegistry.LicenseType.GAME));
    }

    // ---------------- Delegation ----------------

    function test_delegateAndCanOperate() public {
        uint8 scopes = delegations.SCOPE_RUN() | delegations.SCOPE_SPEAK();
        vm.prank(owner);
        delegations.delegate(0, operator, scopes, 100, block.timestamp + 1 days);
        assertTrue(delegations.canOperate(0, operator, delegations.SCOPE_RUN()));
        assertTrue(delegations.canOperate(0, operator, delegations.SCOPE_SPEAK()));
        assertFalse(delegations.canOperate(0, operator, delegations.SCOPE_TRANSACT()));
        assertFalse(delegations.canOperate(0, stranger, delegations.SCOPE_RUN()));
        assertEq(delegations.operatorsOf(0).length, 1);
        assertEq(delegations.operatorsOf(0)[0], operator);
    }

    function test_delegateNonOwnerReverts() public {
        vm.prank(stranger);
        vm.expectRevert(AgentDelegationRegistry.NotOwner.selector);
        delegations.delegate(0, operator, 1, 100, block.timestamp + 1 days);
    }

    function test_delegateValidation() public {
        uint8 run = delegations.SCOPE_RUN();
        uint256 future = block.timestamp + 1 days;
        vm.startPrank(owner);
        vm.expectRevert(AgentDelegationRegistry.InvalidScopes.selector);
        delegations.delegate(0, operator, 0, 100, future);
        vm.expectRevert(AgentDelegationRegistry.InvalidBudget.selector);
        delegations.delegate(0, operator, run, 0, future);
        vm.expectRevert(AgentDelegationRegistry.InvalidExpiry.selector);
        delegations.delegate(0, operator, run, 100, block.timestamp);
        // no delegation exists yet, so revoke reverts
        vm.expectRevert(AgentDelegationRegistry.NoDelegation.selector);
        delegations.revoke(0, operator);
        delegations.delegate(0, operator, run, 100, future);
        vm.expectRevert(AgentDelegationRegistry.AlreadyDelegated.selector);
        delegations.delegate(0, operator, run, 100, future);
        vm.stopPrank();
    }

    function test_revokeDelegation() public {
        vm.prank(owner);
        delegations.delegate(0, operator, 1, 100, block.timestamp + 1 days);
        vm.prank(operator);
        vm.expectRevert(AgentDelegationRegistry.NotOwner.selector);
        delegations.revoke(0, operator);
        vm.prank(owner);
        delegations.revoke(0, operator);
        assertFalse(delegations.canOperate(0, operator, delegations.SCOPE_RUN()));
    }

    function test_delegationExpires() public {
        vm.prank(owner);
        delegations.delegate(0, operator, 1, 100, block.timestamp + 1 days);
        vm.warp(block.timestamp + 1 days + 1);
        assertFalse(delegations.canOperate(0, operator, delegations.SCOPE_RUN()));
    }

    function test_ownershipTransferDoesNotGrantDelegation() public {
        vm.prank(owner);
        delegations.delegate(0, operator, 1, 100, block.timestamp + 1 days);
        vm.prank(owner);
        nft.transferFrom(owner, stranger, 0);
        // new owner is not the operator, and can't undo existing grant except revoke
        assertFalse(delegations.canOperate(0, stranger, delegations.SCOPE_RUN()));
        // new owner may revoke inherited delegation
        vm.prank(stranger);
        delegations.revoke(0, operator);
        assertFalse(delegations.canOperate(0, operator, delegations.SCOPE_RUN()));
    }

    // ---------------- PlatformFeeManager ----------------

    function test_feeTimelock() public {
        assertEq(fees.feeBps(), 250);
        assertEq(fees.treasury(), treasury);
        vm.prank(admin);
        fees.scheduleFee(500);
        assertEq(fees.pendingFeeBps(), 500);
        vm.prank(admin);
        vm.expectRevert();
        fees.applyFee();
        vm.warp(block.timestamp + 48 hours);
        vm.prank(admin);
        fees.applyFee();
        assertEq(fees.feeBps(), 500);
    }

    function test_feeCancelAndCap() public {
        vm.startPrank(admin);
        vm.expectRevert(PlatformFeeManager.FeeAboveCap.selector);
        fees.scheduleFee(1001);
        fees.scheduleFee(500);
        fees.cancelFee();
        vm.expectRevert(PlatformFeeManager.NoFeeScheduled.selector);
        fees.applyFee();
        fees.scheduleFee(500);
        vm.warp(block.timestamp + 48 hours);
        vm.expectRevert(PlatformFeeManager.NoTreasuryScheduled.selector);
        fees.applyTreasury();
        vm.expectRevert(PlatformFeeManager.InvalidTreasury.selector);
        fees.scheduleTreasury(address(0));
        vm.stopPrank();
    }

    function test_treasuryTimelock() public {
        address newTreasury = address(0x9999);
        vm.prank(admin);
        fees.scheduleTreasury(newTreasury);
        vm.warp(block.timestamp + 48 hours);
        vm.prank(admin);
        fees.applyTreasury();
        assertEq(fees.treasury(), newTreasury);
    }

    function test_nonGovernorCannotScheduleFee() public {
        vm.prank(stranger);
        vm.expectRevert();
        fees.scheduleFee(100);
    }
}
