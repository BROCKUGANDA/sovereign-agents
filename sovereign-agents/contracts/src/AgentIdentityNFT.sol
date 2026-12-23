// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721URIStorage, ERC721} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title AgentIdentityNFT
 * @notice ERC-721 identity token for sovereign AI agents.
 *  - Mints are gated by MINTER_ROLE (the platform minting service).
 *  - Creator royalties use ERC-2981 with an immutable global cap.
 *  - Emergency mint suspension is available to DEFAULT_ADMIN_ROLE.
 *  - Token URIs are immutable once set by the mint.
 */
contract AgentIdentityNFT is ERC721URIStorage, ERC2981, AccessControl {
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    uint96 public constant BPS_DENOMINATOR = 10_000;

    uint96 public immutable maxRoyaltyBps;
    uint256 public immutable maxSupply;

    uint256 public nextTokenId;
    uint256 public totalMinted;
    bool public mintingPaused;

    event IdentityMinted(uint256 indexed tokenId, address indexed to, string metadataURI, address royaltyReceiver, uint96 royaltyBps);
    event MintingPausedSet(bool paused);
    event MetadataUpdated(uint256 indexed tokenId, string metadataURI);

    error InvalidAdmin();
    error InvalidMinter();
    error InvalidRoyaltyCap();
    error InvalidRoyalty();
    error InvalidRecipient();
    error InvalidRoyaltyReceiver();
    error MintingIsPaused();
    error MaxSupplyReached();
    error EmptyURI();
    error NotAuthorized();

    constructor(
        string memory name_,
        string memory symbol_,
        address admin_,
        address minter_,
        address defaultRoyaltyReceiver_,
        uint96 defaultRoyaltyBps_,
        uint96 maxRoyaltyBps_,
        uint256 maxSupply_
    ) ERC721(name_, symbol_) {
        if (admin_ == address(0)) revert InvalidAdmin();
        if (minter_ == address(0)) revert InvalidMinter();
        if (maxRoyaltyBps_ > BPS_DENOMINATOR) revert InvalidRoyaltyCap();
        if (defaultRoyaltyBps_ > maxRoyaltyBps_) revert InvalidRoyalty();
        if (defaultRoyaltyBps_ > 0 && defaultRoyaltyReceiver_ == address(0)) revert InvalidRoyaltyReceiver();

        maxRoyaltyBps = maxRoyaltyBps_;
        maxSupply = maxSupply_;

        _grantRole(DEFAULT_ADMIN_ROLE, admin_);
        _grantRole(MINTER_ROLE, minter_);

        if (defaultRoyaltyBps_ > 0) {
            _setDefaultRoyalty(defaultRoyaltyReceiver_, defaultRoyaltyBps_);
        }
    }

    /**
     * @notice Mint a new agent identity.
     * @param to The initial owner (must be non-zero).
     * @param metadataURI Content-addressed metadata URI (ipfs:// or https://).
     * @param royaltyReceiver Creator royalty receiver (zero allowed when royaltyBps == 0).
     * @param royaltyBps ERC-2981 royalty in basis points, capped at maxRoyaltyBps.
     */
    function mint(
        address to,
        string calldata metadataURI,
        address royaltyReceiver,
        uint96 royaltyBps
    ) external onlyRole(MINTER_ROLE) returns (uint256 tokenId) {
        if (mintingPaused) revert MintingIsPaused();
        if (to == address(0)) revert InvalidRecipient();
        if (bytes(metadataURI).length == 0) revert EmptyURI();
        if (royaltyBps > maxRoyaltyBps) revert InvalidRoyalty();
        if (royaltyBps > 0 && royaltyReceiver == address(0)) revert InvalidRoyaltyReceiver();
        if (maxSupply != 0 && totalMinted >= maxSupply) revert MaxSupplyReached();

        tokenId = nextTokenId++;
        totalMinted++;

        _safeMint(to, tokenId);
        _setTokenURI(tokenId, metadataURI);

        if (royaltyBps > 0) {
            _setTokenRoyalty(tokenId, royaltyReceiver, royaltyBps);
        }

        emit IdentityMinted(tokenId, to, metadataURI, royaltyReceiver, royaltyBps);
    }

    /**
     * @notice Self-service mint: the caller becomes the owner of the new identity.
     * @dev Same rules as `mint`, but any wallet may mint for itself (creator-controlled minting).
     */
    function mintOwn(
        string calldata metadataURI,
        address royaltyReceiver,
        uint96 royaltyBps
    ) external returns (uint256 tokenId) {
        if (mintingPaused) revert MintingIsPaused();
        if (bytes(metadataURI).length == 0) revert EmptyURI();
        if (royaltyBps > maxRoyaltyBps) revert InvalidRoyalty();
        if (royaltyBps > 0 && royaltyReceiver == address(0)) revert InvalidRoyaltyReceiver();
        if (maxSupply != 0 && totalMinted >= maxSupply) revert MaxSupplyReached();

        tokenId = nextTokenId++;
        totalMinted++;

        _safeMint(msg.sender, tokenId);
        _setTokenURI(tokenId, metadataURI);

        if (royaltyBps > 0) {
            _setTokenRoyalty(tokenId, royaltyReceiver, royaltyBps);
        }

        emit IdentityMinted(tokenId, msg.sender, metadataURI, royaltyReceiver, royaltyBps);
    }

    /**
     * @notice Update the metadata URI of a token.
     * @dev The current token owner or a MINTER_ROLE holder may update it (e.g.
     *      when an owner edits public metadata or a migration re-pins IPFS).
     */
    function setTokenMetadata(uint256 tokenId, string calldata metadataURI) external {
        if (bytes(metadataURI).length == 0) revert EmptyURI();
        address owner = _ownerOf(tokenId);
        if (owner == address(0)) revert ERC721NonexistentToken(tokenId);
        if (msg.sender != owner && !hasRole(MINTER_ROLE, msg.sender)) revert NotAuthorized();
        _setTokenURI(tokenId, metadataURI);
        emit MetadataUpdated(tokenId, metadataURI);
    }

    /// @notice Emergency suspension of new mints. Existing tokens keep working.
    function setMintingPaused(bool paused) external onlyRole(DEFAULT_ADMIN_ROLE) {
        mintingPaused = paused;
        emit MintingPausedSet(paused);
    }

    /// @notice Update the default royalty applied to tokens minted without a per-token royalty.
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
