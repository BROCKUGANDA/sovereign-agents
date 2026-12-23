// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721URIStorage, ERC721} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title AgentIdentityNFTV2
 * @notice Versioned successor to AgentIdentityNFT with server-signed EIP-712
 * genesis mint vouchers. Every mint is bound to a recipient, agent id hash,
 * collection, tier, edition, tier supply cap and collection supply cap.
 *
 * - Tier and edition are assigned by the platform signer (VOUCHER_SIGNER_ROLE),
 *   never chosen by the minter.
 * - Per-collection and per-collection/tier supply counters are enforced on-chain.
 * - A voucher nonce and an edition can only be consumed once.
 * - No unrestricted admin mint path exists.
 */
contract AgentIdentityNFTV2 is ERC721URIStorage, ERC2981, AccessControl, EIP712, ReentrancyGuard {
    using ECDSA for bytes32;

    bytes32 public constant VOUCHER_SIGNER_ROLE = keccak256("VOUCHER_SIGNER_ROLE");
    uint96 public constant BPS_DENOMINATOR = 10_000;
    uint8 public constant MAX_TIER = 4;

    bytes32 public constant MINT_VOUCHER_TYPEHASH =
        keccak256(
            "MintVoucher(address recipient,bytes32 agentIdHash,bytes32 collectionIdHash,uint8 tier,uint32 edition,uint32 supplyCap,uint32 collectionSupplyCap,uint256 deadline,uint256 nonce)"
        );

    struct MintVoucher {
        address recipient;
        bytes32 agentIdHash;
        bytes32 collectionIdHash;
        uint8 tier;
        uint32 edition;
        uint32 supplyCap;
        uint32 collectionSupplyCap;
        uint256 deadline;
        uint256 nonce;
    }

    uint96 public immutable maxRoyaltyBps;
    uint256 public immutable maxSupply;

    uint256 public nextTokenId;
    uint256 public totalMinted;
    bool public mintingPaused;

    mapping(uint256 => bytes32) public agentIdHashOf;
    mapping(uint256 => uint8) public tierOf;
    mapping(uint256 => bytes32) public collectionOf;
    mapping(uint256 => uint32) public editionOf;

    mapping(uint256 => bool) public usedNonce;
    mapping(bytes32 => mapping(uint32 => bool)) public usedEdition;
    mapping(bytes32 => mapping(uint8 => uint32)) public tierMinted;
    mapping(bytes32 => uint32) public collectionMinted;
    mapping(bytes32 => uint32) public collectionSupplyCaps;

    event IdentityMinted(
        uint256 indexed tokenId,
        address indexed to,
        string metadataURI,
        address royaltyReceiver,
        uint96 royaltyBps
    );
    event GenesisMinted(
        uint256 indexed tokenId,
        address indexed to,
        bytes32 indexed agentIdHash,
        bytes32 collectionIdHash,
        uint8 tier,
        uint32 edition
    );
    event MintingPausedSet(bool paused);
    event MetadataUpdated(uint256 indexed tokenId, string metadataURI);

    error InvalidAdmin();
    error InvalidSigner();
    error InvalidRoyaltyCap();
    error InvalidRoyalty();
    error InvalidRecipient();
    error InvalidRoyaltyReceiver();
    error MintingIsPaused();
    error MaxSupplyReached();
    error EmptyURI();
    error NotAuthorized();
    error VoucherExpired();
    error VoucherAlreadyUsed();
    error InvalidSignature();
    error InvalidTier();
    error InvalidEdition();
    error TierSupplyExhausted();
    error CollectionSupplyExhausted();
    error EditionAlreadyUsed();
    error RecipientMismatch();

    constructor(
        string memory name_,
        string memory symbol_,
        address admin_,
        address voucherSigner_,
        address defaultRoyaltyReceiver_,
        uint96 defaultRoyaltyBps_,
        uint96 maxRoyaltyBps_,
        uint256 maxSupply_
    ) ERC721(name_, symbol_) EIP712("SovereignAgentIdentity", "2") {
        if (admin_ == address(0)) revert InvalidAdmin();
        if (voucherSigner_ == address(0)) revert InvalidSigner();
        if (maxRoyaltyBps_ > BPS_DENOMINATOR) revert InvalidRoyaltyCap();
        if (defaultRoyaltyBps_ > maxRoyaltyBps_) revert InvalidRoyalty();
        if (defaultRoyaltyBps_ > 0 && defaultRoyaltyReceiver_ == address(0)) revert InvalidRoyaltyReceiver();

        maxRoyaltyBps = maxRoyaltyBps_;
        maxSupply = maxSupply_;

        _grantRole(DEFAULT_ADMIN_ROLE, admin_);
        _grantRole(VOUCHER_SIGNER_ROLE, voucherSigner_);

        if (defaultRoyaltyBps_ > 0) {
            _setDefaultRoyalty(defaultRoyaltyReceiver_, defaultRoyaltyBps_);
        }
    }

    function hashVoucher(MintVoucher calldata v) public view returns (bytes32) {
        return
            _hashTypedDataV4(
                keccak256(
                    abi.encode(
                        MINT_VOUCHER_TYPEHASH,
                        v.recipient,
                        v.agentIdHash,
                        v.collectionIdHash,
                        v.tier,
                        v.edition,
                        v.supplyCap,
                        v.collectionSupplyCap,
                        v.deadline,
                        v.nonce
                    )
                )
            );
    }

    /**
     * @notice Mint a genesis identity using a platform-signed voucher.
     * Only the voucher recipient may submit the voucher (prevents front-running).
     */
    function mintWithVoucher(
        MintVoucher calldata voucher,
        bytes calldata signature,
        string calldata metadataURI,
        address royaltyReceiver,
        uint96 royaltyBps
    ) external nonReentrant returns (uint256 tokenId) {
        if (mintingPaused) revert MintingIsPaused();
        if (voucher.recipient == address(0)) revert InvalidRecipient();
        if (msg.sender != voucher.recipient) revert RecipientMismatch();
        if (bytes(metadataURI).length == 0) revert EmptyURI();
        if (royaltyBps > maxRoyaltyBps) revert InvalidRoyalty();
        if (royaltyBps > 0 && royaltyReceiver == address(0)) revert InvalidRoyaltyReceiver();
        if (voucher.deadline < block.timestamp) revert VoucherExpired();
        if (usedNonce[voucher.nonce]) revert VoucherAlreadyUsed();
        if (voucher.tier > MAX_TIER) revert InvalidTier();
        if (voucher.edition == 0) revert InvalidEdition();
        if (usedEdition[voucher.collectionIdHash][voucher.edition]) revert EditionAlreadyUsed();
        if (voucher.supplyCap > 0 && tierMinted[voucher.collectionIdHash][voucher.tier] >= voucher.supplyCap) {
            revert TierSupplyExhausted();
        }
        if (voucher.collectionSupplyCap > 0 && collectionMinted[voucher.collectionIdHash] >= voucher.collectionSupplyCap) {
            revert CollectionSupplyExhausted();
        }
        if (maxSupply != 0 && totalMinted >= maxSupply) revert MaxSupplyReached();

        bytes32 digest = hashVoucher(voucher);
        address recovered = digest.recover(signature);
        if (!hasRole(VOUCHER_SIGNER_ROLE, recovered)) revert InvalidSignature();

        // checks-effects-interactions: all counters are updated before minting.
        usedNonce[voucher.nonce] = true;
        usedEdition[voucher.collectionIdHash][voucher.edition] = true;
        tierMinted[voucher.collectionIdHash][voucher.tier] += 1;
        collectionMinted[voucher.collectionIdHash] += 1;
        if (collectionSupplyCaps[voucher.collectionIdHash] == 0 && voucher.collectionSupplyCap > 0) {
            collectionSupplyCaps[voucher.collectionIdHash] = voucher.collectionSupplyCap;
        }

        tokenId = nextTokenId++;
        totalMinted++;
        agentIdHashOf[tokenId] = voucher.agentIdHash;
        tierOf[tokenId] = voucher.tier;
        collectionOf[tokenId] = voucher.collectionIdHash;
        editionOf[tokenId] = voucher.edition;

        _safeMint(voucher.recipient, tokenId);
        _setTokenURI(tokenId, metadataURI);
        if (royaltyBps > 0) {
            _setTokenRoyalty(tokenId, royaltyReceiver, royaltyBps);
        }

        emit IdentityMinted(tokenId, voucher.recipient, metadataURI, royaltyReceiver, royaltyBps);
        emit GenesisMinted(tokenId, voucher.recipient, voucher.agentIdHash, voucher.collectionIdHash, voucher.tier, voucher.edition);
    }

    function setTokenMetadata(uint256 tokenId, string calldata metadataURI) external {
        if (bytes(metadataURI).length == 0) revert EmptyURI();
        address owner = _ownerOf(tokenId);
        if (owner == address(0)) revert ERC721NonexistentToken(tokenId);
        if (msg.sender != owner && !hasRole(VOUCHER_SIGNER_ROLE, msg.sender)) revert NotAuthorized();
        _setTokenURI(tokenId, metadataURI);
        emit MetadataUpdated(tokenId, metadataURI);
    }

    function setMintingPaused(bool paused) external onlyRole(DEFAULT_ADMIN_ROLE) {
        mintingPaused = paused;
        emit MintingPausedSet(paused);
    }

    function setDefaultRoyalty(address receiver, uint96 feeNumerator) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (feeNumerator > maxRoyaltyBps) revert InvalidRoyalty();
        if (feeNumerator > 0 && receiver == address(0)) revert InvalidRoyaltyReceiver();
        _setDefaultRoyalty(receiver, feeNumerator);
    }

    function supportsInterface(
        bytes4 interfaceId
    ) public view override(ERC721URIStorage, ERC2981, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
