import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { StateCreator } from 'zustand'
import { initialStore } from './store/data'
import { migrateGameState } from './store/migrations'
import type { GameState } from './store/types'
import { createBusinessSlice } from './store/slices/businessSlice'
import { createCommerceSlice } from './store/slices/commerceSlice'
import { createNetworkSlice } from './store/slices/networkSlice'
import { createSettingsSlice } from './store/slices/settingsSlice'
import { createSimulationSlice } from './store/slices/simulationSlice'

const createGameState: StateCreator<GameState> = (set, get, api) => ({
      day: 1,
      stores: [initialStore],
      activeStoreId: 'store-1',
      operations: [],
      demandModifiers: { bread: 1, milk: 1, apples: 1, coffee: 1 },
      automationEnabled: true,
      autoThreshold: 8,
      autoQuantity: 12,
      totalWithdrawn: 0,
      centralWarehouse: {},
      centralWarehouseCosts: {},
      warehouseCapacity: 600,
      sharedAdsEnabled: false,
      ...createCommerceSlice(set, get, api),
      ...createBusinessSlice(set, get, api),
      ...createNetworkSlice(set, get, api),
      ...createSimulationSlice(set, get, api),
      ...createSettingsSlice(set, get, api),
})

export const useGameStore = create<GameState>()(
  persist(createGameState, {
    name: 'market-game-save-v1',
    version: 3,
    migrate: migrateGameState,
  }),
)

export { getDailyRent, getExpansionReadiness, getPriceDemandMultiplier } from './store/helpers'
export type * from './store/types'
