// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {ERC1155Supply} from "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Supply.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title AgentAssetCollection
 * @notice ERC-1155 collection for agent equipment, wearables and editions.
 * Editions are minted in batches by MINTER_ROLE; per-edition royalties use ERC-2981.
 */
contract AgentAssetCollection is ERC1155Supply, ERC2981, AccessControl {
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    uint96 public constant BPS_DENOMINATOR = 10_000;

    uint96 public immutable maxRoyaltyBps;

    uint256 public nextEditionId;
    bool public mintingPaused;

    /// @notice Edition metadata URI (ipfs://...) per token id
    mapping(uint256 => string) private _editionURI;
    /// @notice Maximum supply per edition (0 = uncapped)
    mapping(uint256 => uint256) public editionMaxSupply;
    /// @notice Borderless compatibility label per edition ("all" or "sentinel,oracle" etc.)
    mapping(uint256 => string) public editionCompatibility;

    event EditionCreated(
        uint256 indexed editionId,
        uint256 maxSupply,
        string uri,
        string compatibility,
        address royaltyReceiver,
        uint96 royaltyBps
    );
    event EditionMinted(uint256 indexed editionId, address indexed to, uint256 amount);
    event MintingPausedSet(bool paused);

    error InvalidAdmin();
    error InvalidMinter();
    error InvalidRoyaltyCap();
    error InvalidRoyalty();
    error InvalidRoyaltyReceiver();
    error InvalidReceiver();
    error ZeroAmount();
    error MaxSupplyExceeded();
    error MintingIsPaused();
    error UnknownEdition();
    error EmptyURI();

    constructor(
        string memory uri_,
        address admin_,
        address minter_,
        uint96 maxRoyaltyBps_
    ) ERC1155(uri_) {
        if (admin_ == address(0)) revert InvalidAdmin();
        if (minter_ == address(0)) revert InvalidMinter();
        if (maxRoyaltyBps_ > BPS_DENOMINATOR) revert InvalidRoyaltyCap();

        maxRoyaltyBps = maxRoyaltyBps_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin_);
        _grantRole(MINTER_ROLE, minter_);
    }

    /**
     * @notice Create a new edition and mint the requested amount to `to`.
     */
    function createEdition(
        uint256 maxSupply,
        string calldata uri_,
        string calldata compatibility,
        address to,
        address royaltyReceiver,
        uint96 royaltyBps,
        uint256 initialAmount
    ) external onlyRole(MINTER_ROLE) returns (uint256 editionId) {
        if (mintingPaused) revert MintingIsPaused();
        if (to == address(0)) revert InvalidReceiver();
        if (bytes(uri_).length == 0) revert EmptyURI();
        if (royaltyBps > maxRoyaltyBps) revert InvalidRoyalty();
        if (royaltyBps > 0 && royaltyReceiver == address(0)) revert InvalidRoyaltyReceiver();
        if (maxSupply != 0 && initialAmount > maxSupply) revert MaxSupplyExceeded();

        editionId = nextEditionId++;
        _editionURI[editionId] = uri_;
        editionMaxSupply[editionId] = maxSupply;
        editionCompatibility[editionId] = compatibility;

        if (royaltyBps > 0) {
            _setTokenRoyalty(editionId, royaltyReceiver, royaltyBps);
        }
        if (initialAmount > 0) {
            _mint(to, editionId, initialAmount, "");
            emit EditionMinted(editionId, to, initialAmount);
        }
        emit EditionCreated(editionId, maxSupply, uri_, compatibility, royaltyReceiver, royaltyBps);
    }

    /// @notice Mint additional copies of an existing edition, respecting its max supply.
    function mintEdition(uint256 editionId, address to, uint256 amount) external onlyRole(MINTER_ROLE) {
        if (mintingPaused) revert MintingIsPaused();
        if (to == address(0)) revert InvalidReceiver();
        if (amount == 0) revert ZeroAmount();
        if (editionId >= nextEditionId) revert UnknownEdition();
        uint256 cap = editionMaxSupply[editionId];
        if (cap != 0 && totalSupply(editionId) + amount > cap) revert MaxSupplyExceeded();
        _mint(to, editionId, amount, "");
        emit EditionMinted(editionId, to, amount);
    }

    function setMintingPaused(bool paused) external onlyRole(DEFAULT_ADMIN_ROLE) {
        mintingPaused = paused;
        emit MintingPausedSet(paused);
    }

    /// @notice Returns the metadata URI for an edition (falls back to the contract base URI).
    function uri(uint256 id) public view override returns (string memory) {
        string memory e = _editionURI[id];
        if (bytes(e).length > 0) return e;
        return super.uri(id);
    }

    function supportsInterface(
        bytes4 interfaceId
    ) public view override(ERC1155, ERC2981, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
