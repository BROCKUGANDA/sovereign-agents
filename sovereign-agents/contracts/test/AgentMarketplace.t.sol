// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, Vm} from "forge-std/Test.sol";
import {AgentIdentityNFT} from "../src/AgentIdentityNFT.sol";
import {AgentMarketplace} from "../src/AgentMarketplace.sol";

contract ReentrantBuyer {
    AgentMarketplace public market;
    AgentIdentityNFT public nft;
    AgentMarketplace.Order public order;
    bytes public sig;
    bool public attempted;

    constructor(AgentMarketplace m, AgentIdentityNFT n) {
        market = m;
        nft = n;
    }

    function attack(AgentMarketplace.Order calldata o, bytes calldata s) external payable {
        order = o;
        sig = s;
        market.fillOrder{value: msg.value}(o, s);
    }

    receive() external payable {
        if (!attempted) {
            attempted = true;
            // try to re-enter the same order while it is being filled
            market.fillOrder{value: 0}(order, sig);
        }
    }
}

contract AgentMarketplaceTest is Test {
    AgentIdentityNFT nft;
    AgentMarketplace market;

    address admin = address(0xA11CE);
    address minter = address(0xB0B);
    address creator = address(0xC0FFEE);
    address seller;
    uint256 sellerPk;
    address buyer = address(0xBEEF);
    address treasury = address(0x7A5);
    address stranger = address(0xDEAD);

    uint256 constant ROYALTY_BPS = 500; // 5%
    uint256 constant FEE_BPS = 250; // 2.5%
    uint256 constant PRICE = 1 ether;

    function setUp() public {
        (seller, sellerPk) = makeAddrAndKey("seller");
        nft = new AgentIdentityNFT("Sovereign Agents", "SOVAG", admin, minter, creator, uint96(ROYALTY_BPS), 1000, 0);
        market = new AgentMarketplace(nft, admin, treasury, uint96(FEE_BPS), 1000);

        vm.prank(minter);
        nft.mint(seller, "ipfs://meta/1", creator, uint96(ROYALTY_BPS));

        vm.prank(seller);
        nft.setApprovalForAll(address(market), true);

        vm.deal(buyer, 100 ether);
        vm.deal(stranger, 100 ether);
    }

    function _sign(AgentMarketplace.Order memory o, uint256 pk) internal view returns (bytes memory) {
        bytes32 digest = market.hashOrder(o);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _validOrder() internal view returns (AgentMarketplace.Order memory) {
        return AgentMarketplace.Order({
            seller: seller,
            tokenId: 0,
            paymentToken: address(0),
            price: PRICE,
            nonce: 1,
            deadline: block.timestamp + 1 hours
        });
    }

    function test_happyPathSettlesRoyaltyFeeSellerAndTransfer() public {
        AgentMarketplace.Order memory o = _validOrder();
        bytes memory sig = _sign(o, sellerPk);

        uint256 sellerBefore = seller.balance;
        uint256 creatorBefore = creator.balance;
        uint256 treasuryBefore = treasury.balance;

        vm.prank(buyer);
        market.fillOrder{value: PRICE}(o, sig);

        uint256 royalty = (PRICE * ROYALTY_BPS) / 10_000;
        uint256 fee = (PRICE * FEE_BPS) / 10_000;
        assertEq(creator.balance - creatorBefore, royalty);
        assertEq(treasury.balance - treasuryBefore, fee);
        assertEq(seller.balance - sellerBefore, PRICE - royalty - fee);
        assertEq(nft.ownerOf(0), buyer);
        assertTrue(market.orderUsed(seller, 1));
    }

    function test_replaySameOrderReverts() public {
        AgentMarketplace.Order memory o = _validOrder();
        bytes memory sig = _sign(o, sellerPk);
        vm.prank(buyer);
        market.fillOrder{value: PRICE}(o, sig);

        // seller no longer owns the token AND nonce is used
        vm.prank(stranger);
        vm.expectRevert(AgentMarketplace.OrderAlreadyUsed.selector);
        market.fillOrder{value: PRICE}(o, sig);
    }

    function test_expiredOrderReverts() public {
        AgentMarketplace.Order memory o = _validOrder();
        bytes memory sig = _sign(o, sellerPk);
        vm.warp(block.timestamp + 2 hours);
        vm.prank(buyer);
        vm.expectRevert(AgentMarketplace.OrderExpired.selector);
        market.fillOrder{value: PRICE}(o, sig);
    }

    function test_invalidSignatureReverts() public {
        (, uint256 attackerPk) = makeAddrAndKey("attacker");
        AgentMarketplace.Order memory o = _validOrder();
        bytes memory sig = _sign(o, attackerPk); // not seller
        vm.prank(buyer);
        vm.expectRevert(AgentMarketplace.InvalidSignature.selector);
        market.fillOrder{value: PRICE}(o, sig);
    }

    function test_nonOwnerSellerReverts() public {
        AgentMarketplace.Order memory o = _validOrder();
        // seller transfers token away first
        vm.prank(seller);
        nft.transferFrom(seller, creator, 0);
        bytes memory sig = _sign(o, sellerPk);
        vm.prank(buyer);
        vm.expectRevert(AgentMarketplace.NotTokenOwner.selector);
        market.fillOrder{value: PRICE}(o, sig);
    }

    function test_sellerCannotBuyOwnOrder() public {
        AgentMarketplace.Order memory o = _validOrder();
        bytes memory sig = _sign(o, sellerPk);
        vm.deal(seller, 10 ether);
        vm.prank(seller);
        vm.expectRevert(AgentMarketplace.SellerIsBuyer.selector);
        market.fillOrder{value: PRICE}(o, sig);
    }

    function test_tamperedPriceInvalidatesSignature() public {
        AgentMarketplace.Order memory o = _validOrder();
        bytes memory sig = _sign(o, sellerPk);
        o.price = 0.5 ether; // tampered
        vm.prank(buyer);
        vm.expectRevert(AgentMarketplace.InvalidSignature.selector);
        market.fillOrder{value: 0.5 ether}(o, sig);
    }

    function test_tamperedTokenIdInvalidatesSignature() public {
        AgentMarketplace.Order memory o = _validOrder();
        bytes memory sig = _sign(o, sellerPk);
        o.tokenId = 999;
        vm.prank(buyer);
        vm.expectRevert(AgentMarketplace.InvalidSignature.selector);
        market.fillOrder{value: PRICE}(o, sig);
    }

    function test_insufficientPaymentReverts() public {
        AgentMarketplace.Order memory o = _validOrder();
        bytes memory sig = _sign(o, sellerPk);
        vm.prank(buyer);
        vm.expectRevert(); // payment failures bubble up / insufficient balance
        market.fillOrder{value: PRICE - 1}(o, sig);
    }

    function test_zeroPriceReverts() public {
        AgentMarketplace.Order memory o = _validOrder();
        o.price = 0;
        bytes memory sig = _sign(o, sellerPk);
        vm.prank(buyer);
        vm.expectRevert(AgentMarketplace.InvalidPrice.selector);
        market.fillOrder{value: 0}(o, sig);
    }

    function test_cancelOrderBurnsNonce() public {
        AgentMarketplace.Order memory o = _validOrder();
        bytes memory sig = _sign(o, sellerPk);
        vm.prank(seller);
        market.cancelOrder(o.nonce, o.tokenId);
        vm.prank(buyer);
        vm.expectRevert(AgentMarketplace.OrderAlreadyUsed.selector);
        market.fillOrder{value: PRICE}(o, sig);
    }

    function test_reentrancySameOrderCannotDoubleFill() public {
        ReentrantBuyer attacker = new ReentrantBuyer(market, nft);
        vm.deal(address(attacker), 10 ether);
        AgentMarketplace.Order memory o = _validOrder();
        // seller signs; attacker contract buys and re-enters on receive
        bytes memory sig = _sign(o, sellerPk);
        vm.expectRevert(); // reentrant fill reverts: order already marked used
        attacker.attack{value: PRICE}(o, sig);
        // order was not filled because the whole tx reverted
        assertEq(nft.ownerOf(0), seller);
        assertFalse(market.orderUsed(seller, 1));
    }

    function test_feeCappedAtMax() public {
        vm.prank(admin);
        vm.expectRevert(AgentMarketplace.FeeAboveCap.selector);
        market.setPlatformFee(1001);
        vm.prank(admin);
        market.setPlatformFee(1000);
        assertEq(market.platformFeeBps(), 1000);
    }

    function test_onlyFeeAdminCanChangeFeeOrTreasury() public {
        vm.prank(stranger);
        vm.expectRevert();
        market.setPlatformFee(100);
        vm.prank(stranger);
        vm.expectRevert();
        market.setTreasury(stranger);
    }

    function test_treasuryCanBeUpdated() public {
        address newTreasury = address(0x9999);
        vm.prank(admin);
        market.setTreasury(newTreasury);
        assertEq(market.treasury(), newTreasury);
    }

    function test_domainSeparatorIsChainBound() public {
        bytes32 sep1 = market.domainSeparator();
        vm.chainId(137);
        bytes32 sep2 = market.domainSeparator();
        assertTrue(sep1 != sep2);
    }

    function testFuzz_royaltyPlusFeeNeverExceedsPrice(uint96 royaltyBps, uint96 feeBps, uint128 price) public {
        royaltyBps = uint96(bound(royaltyBps, 0, 1000));
        feeBps = uint96(bound(feeBps, 0, 1000));
        price = uint128(bound(price, 1, 1e24));
        _runFuzzFill(royaltyBps, feeBps, price);
    }

    function _runFuzzFill(uint96 royaltyBps, uint96 feeBps, uint128 price) internal {
        AgentIdentityNFT n = new AgentIdentityNFT("N", "N", admin, minter, creator, royaltyBps, 1000, 0);
        AgentMarketplace m = new AgentMarketplace(n, admin, treasury, feeBps, 1000);
        vm.prank(minter);
        n.mint(seller, "ipfs://m", creator, royaltyBps);

        (address seller2, uint256 pk2) = makeAddrAndKey("seller2");
        vm.prank(seller);
        n.transferFrom(seller, seller2, 0);
        vm.prank(seller2);
        n.setApprovalForAll(address(m), true);

        AgentMarketplace.Order memory o = AgentMarketplace.Order({
            seller: seller2,
            tokenId: 0,
            paymentToken: address(0),
            price: price,
            nonce: 1,
            deadline: block.timestamp + 1 hours
        });
        bytes memory sig = _signOrder(m, o, pk2);

        vm.deal(buyer, price);
        vm.prank(buyer);
        m.fillOrder{value: price}(o, sig);
        assertEq(n.ownerOf(0), buyer);

        (address rr, uint256 royaltyAmount) = n.royaltyInfo(0, price);
        uint256 expectedRoyalty = royaltyBps == 0 ? 0 : royaltyAmount;
        uint256 expectedFee = (uint256(price) * feeBps) / 10_000;
        if (expectedRoyalty + expectedFee > price) expectedFee = uint256(price) - expectedRoyalty;
        if (expectedRoyalty > 0) {
            assertEq(rr, creator);
            assertEq(creator.balance, expectedRoyalty);
        }
        assertEq(treasury.balance, expectedFee);
        assertEq(seller2.balance, uint256(price) - expectedRoyalty - expectedFee);
    }

    function _signOrder(AgentMarketplace m, AgentMarketplace.Order memory o, uint256 pk) internal view returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, m.hashOrder(o));
        return abi.encodePacked(r, s, v);
    }
}
