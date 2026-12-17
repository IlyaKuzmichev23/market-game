import { expandedProducts, initialProducts, initialStore } from './data'
import type { GameState, Store } from './types'

type LegacyGameState = Partial<GameState> & {
  centralWarehouse?: Record<string, number>
  centralWarehouseCosts?: Record<string, number>
  sharedAdsEnabled?: boolean
}

const stageRank = { kiosk: 0, store: 1, network: 2 } as const

export const migrateGameState = (persistedState: unknown): GameState => {
  const saved = persistedState as LegacyGameState
  const sourceStores = saved.stores?.length ? saved.stores : [initialStore]
  const migratedStores = sourceStores.map((store) => {
    const catalog = store.stage === 'kiosk' ? initialProducts : [...initialProducts, ...expandedProducts]
    const products = catalog.map((catalogProduct) => ({
      ...catalogProduct,
      ...store.products.find((product) => product.id === catalogProduct.id),
      stock: store.products.find((product) => product.id === catalogProduct.id)?.stock ?? catalogProduct.stock,
    }))
    return {
      ...initialStore,
      ...store,
      products,
      inventoryCosts: Object.fromEntries(products.map((product) => [
        product.id,
        store.inventoryCosts?.[product.id] ?? product.stock * product.buyPrice,
      ])),
      stockCapacity: store.stockCapacity ?? (store.stage === 'kiosk' ? 80 : store.stage === 'store' ? 180 : 300),
      staff: store.staff ?? { cashier: 0, manager: 0 },
      wageDebt: store.wageDebt ?? 0,
      rentDebt: store.rentDebt ?? 0,
      localAdsEnabled: store.localAdsEnabled ?? false,
      stageUpgrades: store.stageUpgrades ?? { kiosk: 0, store: 0, network: 0 },
    }
  })

  const primaryStore = migratedStores[0] ?? initialStore
  const highestStage = migratedStores.reduce(
    (stage, store) => stageRank[store.stage] > stageRank[stage] ? store.stage : stage,
    primaryStore.stage,
  )
  const catalog = highestStage === 'kiosk' ? initialProducts : [...initialProducts, ...expandedProducts]
  const warehouse = saved.centralWarehouse ?? {}
  const warehouseCosts = saved.centralWarehouseCosts ?? {}
  const products = catalog.map((catalogProduct) => {
    const existingProducts = migratedStores
      .map((store) => store.products.find((product) => product.id === catalogProduct.id))
      .filter((product) => product !== undefined)
    const preferredProduct = existingProducts[0] ?? catalogProduct
    const stock = existingProducts.reduce((sum, product) => sum + product.stock, 0) +
      (warehouse[catalogProduct.id] ?? 0)
    return {
      ...catalogProduct,
      ...preferredProduct,
      stock,
      sellPrice: Math.min(preferredProduct.sellPrice, catalogProduct.buyPrice * 2),
    }
  })
  const inventoryCosts = Object.fromEntries(products.map((product) => [
    product.id,
    migratedStores.reduce((sum, store) => sum + (store.inventoryCosts[product.id] ?? 0), 0) +
      (warehouseCosts[product.id] ?? (warehouse[product.id] ?? 0) * product.buyPrice * 0.8),
  ]))
  const combinedStore: Store = {
    ...primaryStore,
    stage: highestStage,
    name: highestStage === 'network' ? 'Супермаркет «У дома»' : primaryStore.name,
    cash: migratedStores.reduce((sum, store) => sum + store.cash, 0),
    withdrawn: migratedStores.reduce((sum, store) => sum + store.withdrawn, 0),
    products,
    inventoryCosts,
    stockCapacity: Math.max(
      ...migratedStores.map((store) => store.stockCapacity),
      products.reduce((sum, product) => sum + product.stock, 0),
    ),
    staff: {
      cashier: migratedStores.reduce((sum, store) => sum + store.staff.cashier, 0),
      manager: migratedStores.reduce((sum, store) => sum + store.staff.manager, 0),
    },
    wageDebt: migratedStores.reduce((sum, store) => sum + store.wageDebt, 0),
    rentDebt: migratedStores.reduce((sum, store) => sum + store.rentDebt, 0),
    localAdsEnabled: migratedStores.some((store) => store.localAdsEnabled),
    stageUpgrades: {
      kiosk: Math.max(...migratedStores.map((store) => store.stageUpgrades.kiosk)),
      store: Math.max(...migratedStores.map((store) => store.stageUpgrades.store)),
      network: Math.max(...migratedStores.map((store) => store.stageUpgrades.network)),
    },
  }
  const cleanedSaved = { ...saved }
  delete cleanedSaved.centralWarehouse
  delete cleanedSaved.centralWarehouseCosts
  delete cleanedSaved.sharedAdsEnabled

  return {
    ...cleanedSaved,
    stores: [combinedStore],
    activeStoreId: combinedStore.id,
    demandModifiers: saved.demandModifiers ?? { bread: 1, milk: 1, apples: 1, coffee: 1 },
    automationEnabled: saved.automationEnabled ?? true,
    autoThreshold: saved.autoThreshold ?? 8,
    autoQuantity: saved.autoQuantity ?? 12,
    totalWithdrawn: saved.totalWithdrawn ?? combinedStore.withdrawn,
    supermarketAdsEnabled: saved.supermarketAdsEnabled ?? saved.sharedAdsEnabled ?? false,
    operations: (saved.operations ?? []).map((operation) => ({
      ...operation,
      storeId: combinedStore.id,
    })),
    day: saved.day ?? 1,
  } as GameState
}
