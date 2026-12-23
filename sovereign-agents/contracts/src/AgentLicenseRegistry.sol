// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title AgentLicenseRegistry
 * @notice Records commercial licenses issued by an agent's current owner to a
 *  licensee. Licensing is independent of token ownership: owning the NFT does
 *  not grant a license, and issuing a license does not transfer ownership.
 *  Licenses are revocable by the issuing owner and expire automatically.
 */
contract AgentLicenseRegistry is AccessControl {
    bytes32 public constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");

    enum LicenseType {
        PERSONAL,
        COMMERCIAL,
        GAME,
        METAVERSE,
        MEDIA,
        DEVELOPER,
        EXCLUSIVE
    }

    struct License {
        uint256 tokenId;
        address issuer; // owner at issuance time
        address licensee;
        LicenseType licenseType;
        string scope;
        uint64 issuedAt;
        uint64 expiresAt;
        bool revoked;
    }

    /// @notice tokenId => owner resolver contract (ERC-721 ownerOf)
    address public ownerOfContract;

    uint256 public nextLicenseId;
    mapping(uint256 => License) public licenses;
    /// @notice tokenId => active exclusive license id (0 = none)
    mapping(uint256 => uint256) public exclusiveLicenseOf;

    event LicenseIssued(
        uint256 indexed licenseId,
        uint256 indexed tokenId,
        address indexed licensee,
        LicenseType licenseType,
        uint64 expiresAt,
        string scope
    );
    event LicenseRevoked(uint256 indexed licenseId, uint256 indexed tokenId);
    event OwnerResolverUpdated(address indexed resolver);

    error InvalidAddress();
    error InvalidExpiry();
    error NotOwner();
    error NotIssuer();
    error EmptyScope();
    error AlreadyRevoked();
    error ExclusiveConflict();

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

    function ownerOf(uint256 tokenId) public view returns (address) {
        (bool ok, bytes memory data) = ownerOfContract.staticcall(abi.encodeWithSignature("ownerOf(uint256)", tokenId));
        if (!ok || data.length < 32) revert NotOwner();
        return abi.decode(data, (address));
    }

    /**
     * @notice Issue a license for a token. Callable by the current token owner
     *         or a REGISTRAR_ROLE holder.
     */
    function issueLicense(
        uint256 tokenId,
        address licensee,
        LicenseType licenseType,
        string calldata scope,
        uint64 expiresAt
    ) external returns (uint256 licenseId) {
        if (licensee == address(0)) revert InvalidAddress();
        if (expiresAt <= block.timestamp) revert InvalidExpiry();
        if (bytes(scope).length == 0) revert EmptyScope();
        if (msg.sender != ownerOf(tokenId) && !hasRole(REGISTRAR_ROLE, msg.sender)) revert NotOwner();
        if (licenseType == LicenseType.EXCLUSIVE && exclusiveLicenseOf[tokenId] != 0) {
            License storage ex = licenses[exclusiveLicenseOf[tokenId]];
            if (!ex.revoked && ex.expiresAt > block.timestamp) revert ExclusiveConflict();
        }

        licenseId = ++nextLicenseId;
        licenses[licenseId] = License({
            tokenId: tokenId,
            issuer: msg.sender,
            licensee: licensee,
            licenseType: licenseType,
            scope: scope,
            issuedAt: uint64(block.timestamp),
            expiresAt: expiresAt,
            revoked: false
        });
        if (licenseType == LicenseType.EXCLUSIVE) {
            exclusiveLicenseOf[tokenId] = licenseId;
        }
        emit LicenseIssued(licenseId, tokenId, licensee, licenseType, expiresAt, scope);
    }

    /// @notice Revoke a license. Only the issuer (or admin) may revoke.
    function revokeLicense(uint256 licenseId) external {
        License storage lic = licenses[licenseId];
        if (lic.licensee == address(0)) revert NotIssuer();
        if (lic.revoked) revert AlreadyRevoked();
        if (msg.sender != lic.issuer && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) revert NotIssuer();
        lic.revoked = true;
        emit LicenseRevoked(licenseId, lic.tokenId);
    }

    /// @notice True when `licensee` holds a valid, unrevoked, unexpired license for `tokenId`.
    function isLicensed(uint256 tokenId, address licensee, LicenseType licenseType) external view returns (bool) {
        for (uint256 i = 1; i <= nextLicenseId; i++) {
            License storage lic = licenses[i];
            if (
                lic.tokenId == tokenId &&
                lic.licensee == licensee &&
                lic.licenseType == licenseType &&
                !lic.revoked &&
                lic.expiresAt > block.timestamp
            ) {
                return true;
            }
        }
        return false;
    }
}
