import type { BusinessStage, ExpansionReadiness, Operation, Product, Store } from './types'

export const getPriceDemandMultiplier = (product: Product) => {
  const referencePrice = product.referencePrice ?? product.buyPrice * 1.65
  return Math.max(0, Math.min(1.8, (referencePrice / product.sellPrice) ** 1.5))
}

export const getMaxSellPrice = (product: Product) => product.buyPrice * 2

export const nextStageFor = (stage: BusinessStage): BusinessStage | null =>
  stage === 'kiosk' ? 'store' : stage === 'store' ? 'network' : null

export const money = (amount: number) => `${Math.round(amount).toLocaleString('ru-RU')} ₽`

export const operationProfit = (operation: Operation, store: Store) => {
  if (operation.type === 'sale') {
    const cost = operation.cost || operation.items.reduce((sum, item) => {
      const product = store.products.find((entry) => entry.id === item.productId)
      return sum + item.quantity * (product?.buyPrice ?? 0)
    }, 0)
    return operation.revenue - cost
  }
  if (['expansion', 'wage', 'rent', 'advertising', 'upgrade', 'outlet'].includes(operation.type)) {
    return -operation.cost
  }
  return 0
}

export const getExpansionReadiness = (
  store: Store,
  operations: Operation[],
  currentDay: number,
  shiftPhase: 'preparation' | 'open' | 'closed',
): ExpansionReadiness => {
  const nextStage = nextStageFor(store.stage)
  if (!nextStage) {
    return { nextStage: null, cost: 0, salesRequired: 0, salesCompleted: 0, profitRequired: 0, profitCompleted: 0, canExpand: false }
  }

  const requirements = nextStage === 'store'
    ? { cost: 30000, salesRequired: 20, profitRequired: 5000 }
    : { cost: 90000, salesRequired: 50, profitRequired: 15000 }
  const salesCompleted = operations.filter((operation) => operation.storeId === store.id && operation.type === 'sale').length
  const lastCompletedDay = shiftPhase === 'closed' ? currentDay : currentDay - 1
  const startDay = Math.max(1, lastCompletedDay - 2)
  const profitCompleted = lastCompletedDay < 1
    ? 0
    : operations
      .filter((operation) => operation.storeId === store.id && operation.day >= startDay && operation.day <= lastCompletedDay)
      .reduce((sum, operation) => sum + operationProfit(operation, store), 0)

  return {
    ...requirements,
    nextStage,
    salesCompleted,
    profitCompleted,
    canExpand: store.cash >= requirements.cost && salesCompleted >= requirements.salesRequired && profitCompleted >= requirements.profitRequired,
  }
}

export const dailyCapacity = (store: Store) => {
  const baseCustomers = store.stage === 'network' ? 18 : store.stage === 'store' ? 12 : 6
  const internalImprovements = Object.values(store.stageUpgrades).reduce((sum, level) => sum + level, 0)
  return baseCustomers + store.staff.cashier * 3 + store.staff.manager * 4 + internalImprovements
}

export const SHIFT_DURATION_MS = 120_000
export const CUSTOMER_ARRIVAL_DURATION_MS = 3_000

export const totalStock = (products: Product[]) => products.reduce((sum, product) => sum + product.stock, 0)

export const getCustomerAvailabilityFactor = (products: Product[], targetStock: number) => {
  if (!products.length) return 0
  const stockedProducts = products.filter((product) => product.stock > 0).length
  if (!stockedProducts) return 0
  const assortmentCoverage = stockedProducts / products.length
  const stockDepth = Math.min(1, totalStock(products) / Math.max(1, targetStock))
  return assortmentCoverage * stockDepth
}

export const getDailyRent = (store: Store) =>
  store.stage === 'network' ? 1500 : store.stage === 'store' ? 950 : 400
