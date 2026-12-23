// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title AgentDelegationRegistry
 * @notice Operator delegation for agent execution. Ownership of the
 *  AgentIdentityNFT stays with the token holder; this registry records which
 *  addresses may operate an agent (and with which scopes) per token id.
 *  The current NFT owner is always the authority for their token.
 */
contract AgentDelegationRegistry is AccessControl {
    bytes32 public constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");

    uint8 public constant SCOPE_RUN = 1 << 0;
    uint8 public constant SCOPE_SPEAK = 1 << 1;
    uint8 public constant SCOPE_TRANSACT = 1 << 2;
    uint8 public constant SCOPE_DEPLOY = 1 << 3;
    uint8 public constant ALL_SCOPES = SCOPE_RUN | SCOPE_SPEAK | SCOPE_TRANSACT | SCOPE_DEPLOY;

    struct Delegation {
        uint8 scopes;
        uint256 budgetCallsPerDay;
        uint256 expiresAt;
        bool active;
    }

    /// @notice tokenId => operator => delegation
    mapping(uint256 => mapping(address => Delegation)) public delegations;
    /// @notice tokenId => operator addresses (for enumeration)
    mapping(uint256 => address[]) private _operators;

    /// @notice optional owner resolver (e.g. the AgentIdentityNFT ownerOf)
    address public ownerOfContract;

    event Delegated(uint256 indexed tokenId, address indexed operator, uint8 scopes, uint256 budgetCallsPerDay, uint256 expiresAt);
    event Revoked(uint256 indexed tokenId, address indexed operator);
    event OwnerResolverUpdated(address indexed resolver);

    error InvalidAddress();
    error InvalidScopes();
    error InvalidBudget();
    error InvalidExpiry();
    error NotOwner();
    error AlreadyDelegated();
    error NoDelegation();

    constructor(address admin_, address ownerOfContract_) {
        if (admin_ == address(0)) revert InvalidAddress();
        if (ownerOfContract_ == address(0)) revert InvalidAddress();
        ownerOfContract = ownerOfContract_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin_);
        _grantRole(REGISTRAR_ROLE, admin_);
    }

    function setOwnerResolver(address resolver) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (resolver == address(0)) revert InvalidAddress();
        ownerOfContract = resolver;
        emit OwnerResolverUpdated(resolver);
    }

    /// @notice Read the owner of a token from the configured ERC-721 contract.
    function ownerOf(uint256 tokenId) public view returns (address) {
        (bool ok, bytes memory data) = ownerOfContract.staticcall(abi.encodeWithSignature("ownerOf(uint256)", tokenId));
        if (!ok || data.length < 32) revert NotOwner();
        return abi.decode(data, (address));
    }

    /**
     * @notice Grant an operator scoped execution authority over a token.
     * Callable by the token owner or a REGISTRAR_ROLE holder.
     */
    function delegate(
        uint256 tokenId,
        address operator,
        uint8 scopes,
        uint256 budgetCallsPerDay,
        uint256 expiresAt
    ) external {
        if (operator == address(0)) revert InvalidAddress();
        if (scopes == 0 || (scopes & ~ALL_SCOPES) != 0) revert InvalidScopes();
        if (budgetCallsPerDay == 0) revert InvalidBudget();
        if (expiresAt <= block.timestamp) revert InvalidExpiry();
        if (msg.sender != ownerOf(tokenId) && !hasRole(REGISTRAR_ROLE, msg.sender)) revert NotOwner();
        Delegation storage d = delegations[tokenId][operator];
        if (d.active) revert AlreadyDelegated();
        d.scopes = scopes;
        d.budgetCallsPerDay = budgetCallsPerDay;
        d.expiresAt = expiresAt;
        d.active = true;
        _operators[tokenId].push(operator);
        emit Delegated(tokenId, operator, scopes, budgetCallsPerDay, expiresAt);
    }

    /// @notice Revoke an operator. Immediate; cannot be vetoed by the operator.
    function revoke(uint256 tokenId, address operator) external {
        if (msg.sender != ownerOf(tokenId) && !hasRole(REGISTRAR_ROLE, msg.sender)) revert NotOwner();
        Delegation storage d = delegations[tokenId][operator];
        if (!d.active) revert NoDelegation();
        d.active = false;
        d.scopes = 0;
        d.budgetCallsPerDay = 0;
        d.expiresAt = 0;
        emit Revoked(tokenId, operator);
    }

    /// @notice True when `operator` may perform `scope` on `tokenId` right now.
    /// @dev Ownership transfer never transfers delegation; a new owner can revoke
    ///      any inherited grant immediately.
    function canOperate(uint256 tokenId, address operator, uint8 scope) external view returns (bool) {
        if (operator == address(0)) return false;
        Delegation storage d = delegations[tokenId][operator];
        if (!d.active) return false;
        if (block.timestamp > d.expiresAt) return false;
        return (d.scopes & scope) != 0;
    }

    function operatorsOf(uint256 tokenId) external view returns (address[] memory) {
        return _operators[tokenId];
    }
}
