// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title Taha Umar Supply Chain Contract
/// @notice Tracks product registration and controlled ownership flow in a supply chain.
contract TahaUmarSupplyChain is AccessControl {
    bytes32 public constant MANUFACTURER_ROLE = keccak256("MANUFACTURER_ROLE");
    bytes32 public constant DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE");
    bytes32 public constant RETAILER_ROLE = keccak256("RETAILER_ROLE");
    bytes32 public constant CUSTOMER_ROLE = keccak256("CUSTOMER_ROLE");

    /// @notice Product lifecycle status.
    enum Status {
        Manufactured,
        InTransit,
        Delivered
    }

    /// @notice Product state tracked on-chain.
    struct Product {
        uint256 id;
        string name;
        string description;
        address currentOwner;
        Status status;
    }

    /// @notice Immutable audit trail entry.
    struct HistoryEntry {
        address from;
        address to;
        uint256 timestamp;
        Status status;
    }

    error ProductAlreadyExists(uint256 productId);
    error ProductNotFound(uint256 productId);
    error CallerNotCurrentOwner(address caller, address currentOwner);
    error InvalidRoleTransition(address fromOwner, address toOwner);
    error InvalidNewOwnerAddress();

    mapping(uint256 => Product) private _products;
    mapping(uint256 => bool) private _productExists;
    mapping(uint256 => HistoryEntry[]) private _productHistory;

    event ProductRegistered(uint256 indexed productId, address indexed manufacturer, string name);
    event OwnershipTransferred(
        uint256 indexed productId,
        address indexed previousOwner,
        address indexed newOwner,
        Status newStatus
    );

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /// @notice Registers a new product.
    /// @dev Only callable by a manufacturer role holder.
    /// @param productId Unique product identifier.
    /// @param name Product name.
    /// @param description Product description.
    function registerProduct(
        uint256 productId,
        string calldata name,
        string calldata description
    ) external onlyRole(MANUFACTURER_ROLE) {
        if (_productExists[productId]) revert ProductAlreadyExists(productId);

        _products[productId] = Product({
            id: productId,
            name: name,
            description: description,
            currentOwner: msg.sender,
            status: Status.Manufactured
        });
        _productExists[productId] = true;

        _productHistory[productId].push(
            HistoryEntry({
                from: address(0),
                to: msg.sender,
                timestamp: block.timestamp,
                status: Status.Manufactured
            })
        );

        emit ProductRegistered(productId, msg.sender, name);
    }

    /// @notice Transfers product ownership following the allowed role progression.
    /// @param productId Existing product identifier.
    /// @param newOwner Next owner in the chain.
    function transferOwnership(uint256 productId, address newOwner) external {
        if (!_productExists[productId]) revert ProductNotFound(productId);
        if (newOwner == address(0)) revert InvalidNewOwnerAddress();

        Product storage product = _products[productId];
        if (msg.sender != product.currentOwner) {
            revert CallerNotCurrentOwner(msg.sender, product.currentOwner);
        }

        Status nextStatus = _validateTransitionAndGetStatus(msg.sender, newOwner);

        address previousOwner = product.currentOwner;
        product.currentOwner = newOwner;
        product.status = nextStatus;

        _productHistory[productId].push(
            HistoryEntry({
                from: previousOwner,
                to: newOwner,
                timestamp: block.timestamp,
                status: nextStatus
            })
        );

        emit OwnershipTransferred(productId, previousOwner, newOwner, nextStatus);
    }

    /// @notice Returns product details.
    /// @param productId Existing product identifier.
    function getProduct(uint256 productId) external view returns (Product memory) {
        if (!_productExists[productId]) revert ProductNotFound(productId);
        return _products[productId];
    }

    /// @notice Returns complete audit history for a product.
    /// @param productId Existing product identifier.
    function getProductHistory(uint256 productId) external view returns (HistoryEntry[] memory) {
        if (!_productExists[productId]) revert ProductNotFound(productId);
        return _productHistory[productId];
    }

    function _validateTransitionAndGetStatus(
        address fromOwner,
        address toOwner
    ) internal view returns (Status) {
        if (hasRole(MANUFACTURER_ROLE, fromOwner) && hasRole(DISTRIBUTOR_ROLE, toOwner)) {
            return Status.InTransit;
        }

        if (hasRole(DISTRIBUTOR_ROLE, fromOwner) && hasRole(RETAILER_ROLE, toOwner)) {
            return Status.InTransit;
        }

        if (hasRole(RETAILER_ROLE, fromOwner) && hasRole(CUSTOMER_ROLE, toOwner)) {
            return Status.Delivered;
        }

        revert InvalidRoleTransition(fromOwner, toOwner);
    }
}
