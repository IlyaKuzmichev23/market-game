import { expandedProducts, initialProducts, initialStore } from './data'
import type { GameState } from './types'

export const migrateGameState = (persistedState: unknown): GameState => {
        const saved = persistedState as Partial<GameState>
        const sourceStores = saved.stores ?? [initialStore]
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
        const catalog = migratedStores[0]?.products ?? initialProducts
        return {
          ...saved,
          stores: migratedStores,
          activeStoreId: migratedStores.some((store) => store.id === saved.activeStoreId)
            ? saved.activeStoreId!
            : migratedStores[0]?.id ?? 'store-1',
          demandModifiers: saved.demandModifiers ?? { bread: 1, milk: 1, apples: 1, coffee: 1 },
          automationEnabled: saved.automationEnabled ?? true,
          autoThreshold: saved.autoThreshold ?? 8,
          autoQuantity: saved.autoQuantity ?? 12,
          totalWithdrawn: saved.totalWithdrawn ?? 0,
          centralWarehouse: saved.centralWarehouse ?? Object.fromEntries(catalog.map((product) => [product.id, 0])),
          centralWarehouseCosts: saved.centralWarehouseCosts ?? Object.fromEntries(catalog.map((product) => [
            product.id,
            (saved.centralWarehouse?.[product.id] ?? 0) * product.buyPrice,
          ])),
          warehouseCapacity: saved.warehouseCapacity ?? 600,
          sharedAdsEnabled: saved.sharedAdsEnabled ?? false,
          operations: saved.operations ?? [],
          day: saved.day ?? 1,
        } as GameState
      }
