export type BusinessStage = 'kiosk' | 'store' | 'network'

export type EmployeeRole = 'cashier' | 'manager'

export type OperationType =
  | 'sale'
  | 'purchase'
  | 'withdraw'
  | 'expansion'
  | 'wage'
  | 'rent'
  | 'advertising'
  | 'upgrade'
  | 'staffing'
  | 'wholesale'
  | 'shift'
  | 'transfer'
  | 'funding'
  | 'outlet'
  | 'automationBlocked'
  | 'advertisingBlocked'

export type Product = {
  id: string
  name: string
  category: string
  buyPrice: number
  sellPrice: number
  referencePrice?: number
  stock: number
  emoji: string
  demand: number
}

export type Operation = {
  id: string
  type: OperationType
  storeId: string
  storeName: string
  day: number
  time?: string
  createdAt: string
  description: string
  items: { productId: string; name: string; quantity: number; amount: number }[]
  revenue: number
  cost: number
  cashBefore: number
  cashAfter: number
  stockBefore: Record<string, number>
  stockAfter: Record<string, number>
  relatedStoreId?: string
  relatedStoreName?: string
  relatedStockBefore?: Record<string, number>
  relatedStockAfter?: Record<string, number>
  warehouseBefore?: Record<string, number>
  warehouseAfter?: Record<string, number>
  relatedCashBefore?: number
  relatedCashAfter?: number
  inventoryValueMoved?: number
  staffBefore?: Record<EmployeeRole, number>
  staffAfter?: Record<EmployeeRole, number>
  automation?: boolean
}

export type Store = {
  id: string
  name: string
  stage: BusinessStage
  cash: number
  withdrawn: number
  products: Product[]
  inventoryCosts: Record<string, number>
  stockCapacity: number
  staff: Record<EmployeeRole, number>
  wageDebt: number
  rentDebt: number
  localAdsEnabled: boolean
  stageUpgrades: Record<BusinessStage, number>
}

export type PendingCustomerArrival = {
  id: string
  storeId: string
  startedAtMs: number
  animationDelayMs: number
}

export type ExpansionReadiness = {
  nextStage: BusinessStage | null
  cost: number
  salesRequired: number
  salesCompleted: number
  profitRequired: number
  profitCompleted: number
  canExpand: boolean
}

export type GameState = {
  day: number
  stores: Store[]
  activeStoreId: string
  operations: Operation[]
  demandModifiers: Record<string, number>
  automationEnabled: boolean
  autoThreshold: number
  autoQuantity: number
  totalWithdrawn: number
  sharedAdsEnabled: boolean
  centralWarehouse: Record<string, number>
  centralWarehouseCosts: Record<string, number>
  warehouseCapacity: number
  shiftPhase: 'preparation' | 'open' | 'closed'
  shiftElapsedMs: number
  shiftCustomersByStore: Record<string, number>
  shiftCustomersSpawnedByStore: Record<string, number>
  shiftCustomersServedByStore: Record<string, number>
  pendingCustomerArrivals: PendingCustomerArrival[]
  getActiveStore: () => Store
  selectStore: (storeId: string) => string
  purchase: (productId: string, quantity: number) => string
  withdraw: (amount: number) => string
  startShift: () => string
  advanceShift: (elapsedMs: number) => void
  closeShift: () => string
  expand: () => string
  setPrice: (productId: string, price: number) => string
  hireEmployee: (role: EmployeeRole) => string
  fireEmployee: (role: EmployeeRole) => string
  setLocalAds: (enabled: boolean) => string
  setSharedAds: (enabled: boolean) => string
  buyStageUpgrade: () => string
  wholesalePurchase: (productId: string, quantity: number) => string
  transferFromWarehouse: (productId: string, quantity: number) => string
  transferBetweenStores: (productId: string, quantity: number, destinationId: string) => string
  fundOutlet: (destinationId: string, amount: number) => string
  openOutlet: () => string
  setAutomation: (enabled: boolean, threshold: number, quantity: number) => string
  resetDemand: () => void
  adaptDemand: () => void
  resetGame: () => void
}

export type CommerceSlice = Pick<GameState, 'purchase' | 'setPrice' | 'withdraw'>
export type BusinessSlice = Pick<GameState, 'hireEmployee' | 'fireEmployee' | 'setLocalAds' | 'setSharedAds' | 'buyStageUpgrade' | 'expand'>
export type NetworkSlice = Pick<GameState, 'wholesalePurchase' | 'transferFromWarehouse' | 'transferBetweenStores' | 'fundOutlet' | 'openOutlet'>
export type SimulationSlice = Pick<GameState, 'startShift' | 'advanceShift' | 'closeShift' | 'adaptDemand'>
export type SettingsSlice = Pick<GameState, 'getActiveStore' | 'selectStore' | 'setAutomation' | 'resetDemand' | 'resetGame'>

