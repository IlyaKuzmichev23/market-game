import { expandedProducts, initialProducts, initialStore } from './data'
import type { GameState } from './types'

type LegacyGameState = Partial<GameState> & {
  supermarketAdsEnabled?: boolean
}

export const migrateGameState = (persistedState: unknown): GameState => {
  const saved = persistedState as LegacyGameState
  const sourceStores = saved.stores?.length ? saved.stores : [initialStore]
  const stores = sourceStores.map((store, index) => {
    const catalog = store.stage === 'kiosk' ? initialProducts : [...initialProducts, ...expandedProducts]
    const products = catalog.map((catalogProduct) => {
      const savedProduct = store.products?.find((product) => product.id === catalogProduct.id)
      return {
        ...catalogProduct,
        ...savedProduct,
        stock: savedProduct?.stock ?? catalogProduct.stock,
        sellPrice: Math.min(savedProduct?.sellPrice ?? catalogProduct.sellPrice, catalogProduct.buyPrice * 2),
      }
    })
    return {
      ...initialStore,
      ...store,
      id: store.id ?? `store-${index + 1}`,
      name: store.stage === 'network' && store.name?.includes('Супермаркет')
        ? index === 0 ? 'Магазин сети · Центр' : `Магазин сети · ${index + 1}`
        : store.name,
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
  const activeStoreId = stores.some((store) => store.id === saved.activeStoreId)
    ? saved.activeStoreId!
    : stores[0].id
  const state = {
    ...saved,
    stores,
    activeStoreId,
    demandModifiers: saved.demandModifiers ?? { bread: 1, milk: 1, apples: 1, coffee: 1 },
    automationEnabled: saved.automationEnabled ?? true,
    autoThreshold: saved.autoThreshold ?? 8,
    autoQuantity: saved.autoQuantity ?? 12,
    totalWithdrawn: saved.totalWithdrawn ?? stores.reduce((sum, store) => sum + store.withdrawn, 0),
    sharedAdsEnabled: saved.sharedAdsEnabled ?? saved.supermarketAdsEnabled ?? false,
    centralWarehouse: saved.centralWarehouse ?? {},
    centralWarehouseCosts: saved.centralWarehouseCosts ?? {},
    warehouseCapacity: saved.warehouseCapacity ?? 600,
    shiftPhase: saved.shiftPhase ?? 'preparation',
    shiftElapsedMs: saved.shiftElapsedMs ?? 0,
    shiftCustomersByStore: saved.shiftCustomersByStore ?? {},
    shiftCustomersSpawnedByStore: saved.shiftCustomersSpawnedByStore ?? saved.shiftCustomersServedByStore ?? {},
    shiftCustomersServedByStore: saved.shiftCustomersServedByStore ?? {},
    pendingCustomerArrivals: saved.pendingCustomerArrivals ?? [],
    operations: saved.operations ?? [],
    day: saved.day ?? 1,
  }
  return state as GameState
}
