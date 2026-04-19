const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("TahaUmarSupplyChain", function () {
  async function deployFixture() {
    const [admin, manufacturer, distributor, retailer, customer, outsider] =
      await ethers.getSigners();

    const SupplyChain = await ethers.getContractFactory("TahaUmarSupplyChain");
    const supplyChain = await SupplyChain.deploy();
    await supplyChain.waitForDeployment();

    const MANUFACTURER_ROLE = await supplyChain.MANUFACTURER_ROLE();
    const DISTRIBUTOR_ROLE = await supplyChain.DISTRIBUTOR_ROLE();
    const RETAILER_ROLE = await supplyChain.RETAILER_ROLE();
    const CUSTOMER_ROLE = await supplyChain.CUSTOMER_ROLE();
    const DEFAULT_ADMIN_ROLE = await supplyChain.DEFAULT_ADMIN_ROLE();

    return {
      supplyChain,
      admin,
      manufacturer,
      distributor,
      retailer,
      customer,
      outsider,
      MANUFACTURER_ROLE,
      DISTRIBUTOR_ROLE,
      RETAILER_ROLE,
      CUSTOMER_ROLE,
      DEFAULT_ADMIN_ROLE,
    };
  }

  describe("Feature A - Roles", function () {
    it("assigns deployer as admin", async function () {
      const { supplyChain, admin, DEFAULT_ADMIN_ROLE } = await deployFixture();
      expect(await supplyChain.hasRole(DEFAULT_ADMIN_ROLE, admin.address)).to.equal(true);
    });

    it("allows only admin to grant roles", async function () {
      const { supplyChain, admin, outsider, manufacturer, MANUFACTURER_ROLE } =
        await deployFixture();

      await expect(
        supplyChain.connect(outsider).grantRole(MANUFACTURER_ROLE, manufacturer.address)
      ).to.be.revertedWithCustomError(supplyChain, "AccessControlUnauthorizedAccount");

      await expect(supplyChain.grantRole(MANUFACTURER_ROLE, manufacturer.address))
        .to.emit(supplyChain, "RoleGranted")
        .withArgs(MANUFACTURER_ROLE, manufacturer.address, admin.address);
    });
  });

  describe("Feature C - registerProduct", function () {
    it("reverts when caller is not manufacturer", async function () {
      const { supplyChain, outsider } = await deployFixture();
      await expect(
        supplyChain.connect(outsider).registerProduct(1, "Tea", "Premium black tea")
      ).to.be.revertedWithCustomError(supplyChain, "AccessControlUnauthorizedAccount");
    });

    it("registers product for manufacturer and sets initial state", async function () {
      const { supplyChain, manufacturer, MANUFACTURER_ROLE } = await deployFixture();
      await supplyChain.grantRole(MANUFACTURER_ROLE, manufacturer.address);

      await expect(
        supplyChain.connect(manufacturer).registerProduct(1, "Tea", "Premium black tea")
      )
        .to.emit(supplyChain, "ProductRegistered")
        .withArgs(1, manufacturer.address, "Tea");

      const product = await supplyChain.getProduct(1);
      expect(product.id).to.equal(1n);
      expect(product.name).to.equal("Tea");
      expect(product.description).to.equal("Premium black tea");
      expect(product.currentOwner).to.equal(manufacturer.address);
      expect(product.status).to.equal(0n);
    });

    it("reverts when registering a duplicate product id", async function () {
      const { supplyChain, manufacturer, MANUFACTURER_ROLE } = await deployFixture();
      await supplyChain.grantRole(MANUFACTURER_ROLE, manufacturer.address);

      await supplyChain.connect(manufacturer).registerProduct(2, "Salt", "Sea salt");

      await expect(
        supplyChain.connect(manufacturer).registerProduct(2, "Salt", "Sea salt")
      ).to.be.revertedWithCustomError(supplyChain, "ProductAlreadyExists");
    });
  });

  describe("Feature C - transferOwnership and history", function () {
    async function setupProduct() {
      const fixture = await deployFixture();
      const {
        supplyChain,
        manufacturer,
        distributor,
        retailer,
        customer,
        MANUFACTURER_ROLE,
        DISTRIBUTOR_ROLE,
        RETAILER_ROLE,
        CUSTOMER_ROLE,
      } = fixture;

      await supplyChain.grantRole(MANUFACTURER_ROLE, manufacturer.address);
      await supplyChain.grantRole(DISTRIBUTOR_ROLE, distributor.address);
      await supplyChain.grantRole(RETAILER_ROLE, retailer.address);
      await supplyChain.grantRole(CUSTOMER_ROLE, customer.address);

      await supplyChain.connect(manufacturer).registerProduct(11, "Rice", "Organic basmati rice");
      return fixture;
    }

    it("reverts for unknown product id", async function () {
      const { supplyChain, manufacturer, distributor, MANUFACTURER_ROLE } = await deployFixture();
      await supplyChain.grantRole(MANUFACTURER_ROLE, manufacturer.address);

      await expect(
        supplyChain.connect(manufacturer).transferOwnership(999, distributor.address)
      ).to.be.revertedWithCustomError(supplyChain, "ProductNotFound");
    });

    it("reverts if caller is not current owner", async function () {
      const { supplyChain, distributor } = await setupProduct();
      await expect(
        supplyChain.connect(distributor).transferOwnership(11, distributor.address)
      ).to.be.revertedWithCustomError(supplyChain, "CallerNotCurrentOwner");
    });

    it("enforces role-based transition manufacturer -> distributor", async function () {
      const { supplyChain, manufacturer, customer } = await setupProduct();
      await expect(
        supplyChain.connect(manufacturer).transferOwnership(11, customer.address)
      ).to.be.revertedWithCustomError(supplyChain, "InvalidRoleTransition");
    });

    it("enforces role-based transition distributor -> retailer", async function () {
      const { supplyChain, manufacturer, distributor, customer } = await setupProduct();

      await supplyChain.connect(manufacturer).transferOwnership(11, distributor.address);

      await expect(
        supplyChain.connect(distributor).transferOwnership(11, customer.address)
      ).to.be.revertedWithCustomError(supplyChain, "InvalidRoleTransition");
    });

    it("reverts when new owner is the zero address", async function () {
      const { supplyChain, manufacturer } = await setupProduct();
      await expect(
        supplyChain.connect(manufacturer).transferOwnership(11, ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(supplyChain, "InvalidNewOwnerAddress");
    });

    it("completes full flow manufacturer -> distributor -> retailer -> customer", async function () {
      const { supplyChain, manufacturer, distributor, retailer, customer } = await setupProduct();

      await expect(supplyChain.connect(manufacturer).transferOwnership(11, distributor.address))
        .to.emit(supplyChain, "OwnershipTransferred")
        .withArgs(11, manufacturer.address, distributor.address, 1);

      let product = await supplyChain.getProduct(11);
      expect(product.currentOwner).to.equal(distributor.address);
      expect(product.status).to.equal(1n);

      await expect(supplyChain.connect(distributor).transferOwnership(11, retailer.address))
        .to.emit(supplyChain, "OwnershipTransferred")
        .withArgs(11, distributor.address, retailer.address, 1);

      product = await supplyChain.getProduct(11);
      expect(product.currentOwner).to.equal(retailer.address);
      expect(product.status).to.equal(1n);

      await expect(supplyChain.connect(retailer).transferOwnership(11, customer.address))
        .to.emit(supplyChain, "OwnershipTransferred")
        .withArgs(11, retailer.address, customer.address, 2);

      product = await supplyChain.getProduct(11);
      expect(product.currentOwner).to.equal(customer.address);
      expect(product.status).to.equal(2n);
    });

    it("stores complete audit trail in product history", async function () {
      const { supplyChain, manufacturer, distributor, retailer, customer } = await setupProduct();

      await supplyChain.connect(manufacturer).transferOwnership(11, distributor.address);
      await supplyChain.connect(distributor).transferOwnership(11, retailer.address);
      await supplyChain.connect(retailer).transferOwnership(11, customer.address);

      const history = await supplyChain.getProductHistory(11);

      expect(history.length).to.equal(4);

      expect(history[0].from).to.equal(ethers.ZeroAddress);
      expect(history[0].to).to.equal(manufacturer.address);
      expect(history[0].status).to.equal(0n);

      expect(history[1].from).to.equal(manufacturer.address);
      expect(history[1].to).to.equal(distributor.address);
      expect(history[1].status).to.equal(1n);

      expect(history[2].from).to.equal(distributor.address);
      expect(history[2].to).to.equal(retailer.address);
      expect(history[2].status).to.equal(1n);

      expect(history[3].from).to.equal(retailer.address);
      expect(history[3].to).to.equal(customer.address);
      expect(history[3].status).to.equal(2n);
    });

    it("reverts getters for unknown product id", async function () {
      const { supplyChain } = await deployFixture();

      await expect(supplyChain.getProduct(404)).to.be.revertedWithCustomError(
        supplyChain,
        "ProductNotFound"
      );
      await expect(supplyChain.getProductHistory(404)).to.be.revertedWithCustomError(
        supplyChain,
        "ProductNotFound"
      );
    });
  });
});
