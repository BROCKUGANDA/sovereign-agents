// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {AgentIdentityNFT} from "../src/AgentIdentityNFT.sol";
import {AgentAssetCollection} from "../src/AgentAssetCollection.sol";
import {AgentMarketplace} from "../src/AgentMarketplace.sol";
import {AgentAuction} from "../src/AgentAuction.sol";
import {AgentLicenseRegistry} from "../src/AgentLicenseRegistry.sol";
import {AgentDelegationRegistry} from "../src/AgentDelegationRegistry.sol";
import {PlatformFeeManager} from "../src/PlatformFeeManager.sol";

/**
 * @notice Deploys the full Sovereign Agents contract suite.
 *
 * Required env:
 *   ADMIN_ADDRESS      - multisig / admin (defaults to deployer when unset)
 *   MINTER_ADDRESS     - backend minting service address
 *   ROYALTY_RECEIVER   - default creator royalty receiver
 *   TREASURY_ADDRESS   - marketplace fee treasury
 *
 * Optional env:
 *   DEFAULT_ROYALTY_BPS (500), MAX_ROYALTY_BPS (1000),
 *   PLATFORM_FEE_BPS (250), MAX_FEE_BPS (1000), FEE_DELAY_SECONDS (172800)
 *
 * Usage:
 *   forge script script/Deploy.s.sol --rpc-url $RPC_URL --broadcast --verify
 */
contract Deploy is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);

        address admin = vm.envOr("ADMIN_ADDRESS", deployer);
        address minter = vm.envOr("MINTER_ADDRESS", deployer);
        address royaltyReceiver = vm.envOr("ROYALTY_RECEIVER", deployer);
        address treasury = vm.envOr("TREASURY_ADDRESS", deployer);

        uint96 defaultRoyaltyBps = uint96(vm.envOr("DEFAULT_ROYALTY_BPS", uint256(500)));
        uint96 maxRoyaltyBps = uint96(vm.envOr("MAX_ROYALTY_BPS", uint256(1000)));
        uint96 platformFeeBps = uint96(vm.envOr("PLATFORM_FEE_BPS", uint256(250)));
        uint96 maxFeeBps = uint96(vm.envOr("MAX_FEE_BPS", uint256(1000)));
        uint256 feeDelay = vm.envOr("FEE_DELAY_SECONDS", uint256(48 hours));

        vm.startBroadcast(pk);

        AgentIdentityNFT nft = new AgentIdentityNFT(
            "Sovereign Agents",
            "SOVAG",
            admin,
            minter,
            royaltyReceiver,
            defaultRoyaltyBps,
            maxRoyaltyBps,
            0
        );

        AgentAssetCollection assets = new AgentAssetCollection(
            "https://api.aiazimara.com/api/metadata/{id}.json",
            admin,
            minter,
            maxRoyaltyBps
        );

        AgentMarketplace marketplace = new AgentMarketplace(nft, admin, treasury, platformFeeBps, maxFeeBps);
        AgentAuction auction = new AgentAuction(nft, admin, treasury, platformFeeBps, maxFeeBps);
        AgentLicenseRegistry licenses = new AgentLicenseRegistry(admin, address(nft));
        AgentDelegationRegistry delegations = new AgentDelegationRegistry(admin, address(nft));
        PlatformFeeManager fees = new PlatformFeeManager(admin, treasury, platformFeeBps, maxFeeBps, feeDelay);

        vm.stopBroadcast();

        console2.log("AgentIdentityNFT       ", address(nft));
        console2.log("AgentAssetCollection   ", address(assets));
        console2.log("AgentMarketplace       ", address(marketplace));
        console2.log("AgentAuction           ", address(auction));
        console2.log("AgentLicenseRegistry   ", address(licenses));
        console2.log("AgentDelegationRegistry", address(delegations));
        console2.log("PlatformFeeManager     ", address(fees));
    }
}
