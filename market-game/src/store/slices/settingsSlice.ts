import type { StateCreator } from 'zustand'
import type { GameState, SettingsSlice } from '../types'
import { initialProducts, initialStore } from '../data'

export const createSettingsSlice: StateCreator<GameState, [], [], SettingsSlice> = (set, get) => ({
      getActiveStore: () => get().stores.find((store) => store.id === get().activeStoreId) ?? get().stores[0],
      selectStore: (storeId) => {
        const state = get()
        if (!state.stores.some((store) => store.id === storeId)) return 'Торговая точка не найдена.'
        set({ activeStoreId: storeId })
        return ''
      },
      setAutomation: (enabled, threshold, quantity) => {
        if (get().shiftPhase === 'open') return 'Настраивать автозаказ можно только между сменами.'
        set({ automationEnabled: enabled, autoThreshold: threshold, autoQuantity: quantity })
        return 'Правило автозаказа сохранено.'
      },
      resetDemand: () => set({ demandModifiers: { bread: 1, milk: 1, apples: 1, coffee: 1 } }),
      resetGame: () => set({
        day: 1,
        stores: [{
          ...initialStore,
          products: initialProducts.map((product) => ({ ...product })),
          inventoryCosts: Object.fromEntries(initialProducts.map((product) => [product.id, product.stock * product.buyPrice])),
          staff: { cashier: 0, manager: 0 },
          stageUpgrades: { kiosk: 0, store: 0, network: 0 },
        }],
        activeStoreId: 'store-1',
        operations: [],
        demandModifiers: { bread: 1, milk: 1, apples: 1, coffee: 1 },
        automationEnabled: true,
        autoThreshold: 8,
        autoQuantity: 12,
        totalWithdrawn: 0,
        sharedAdsEnabled: false,
        centralWarehouse: {},
        centralWarehouseCosts: {},
        warehouseCapacity: 600,
        shiftPhase: 'preparation',
        shiftElapsedMs: 0,
        shiftCustomersByStore: {},
        shiftCustomersServedByStore: {},
      }),
})
