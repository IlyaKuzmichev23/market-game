import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type BusinessStage = 'kiosk' | 'store' | 'network'
export type EmployeeRole = 'cashier' | 'manager'
export type OperationType =
  | 'sale'
  | 'purchase'
  | 'withdraw'
  | 'expansion'
  | 'wage'
  | 'advertising'
  | 'upgrade'
  | 'staffing'
  | 'wholesale'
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
  localAdsEnabled: boolean
  stageUpgrades: Record<BusinessStage, number>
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

type GameState = {
  day: number
  stores: Store[]
  activeStoreId: string
  operations: Operation[]
  demandModifiers: Record<string, number>
  automationEnabled: boolean
  autoThreshold: number
  autoQuantity: number
  totalWithdrawn: number
  centralWarehouse: Record<string, number>
  centralWarehouseCosts: Record<string, number>
  warehouseCapacity: number
  sharedAdsEnabled: boolean
  getActiveStore: () => Store
  selectStore: (storeId: string) => string
  sellRandom: () => string
  purchase: (productId: string, quantity: number) => string
  withdraw: (amount: number) => string
  generateDay: (days: number) => string
  expand: () => string
  setPrice: (productId: string, price: number) => string
  hireEmployee: (role: EmployeeRole) => string
  fireEmployee: (role: EmployeeRole) => string
  setLocalAds: (enabled: boolean) => string
  setSharedAds: (enabled: boolean) => string
  buyStageUpgrade: () => string
  openOutlet: () => string
  transferFromWarehouse: (productId: string, quantity: number) => string
  transferBetweenStores: (productId: string, quantity: number, destinationId: string) => string
  wholesalePurchase: (productId: string, quantity: number) => string
  fundOutlet: (destinationId: string, amount: number) => string
  setAutomation: (enabled: boolean, threshold: number, quantity: number) => void
  resetDemand: () => void
  adaptDemand: () => void
  resetGame: () => void
}

const initialProducts: Product[] = [
  { id: 'bread', name: 'Хлеб', category: 'Выпечка', buyPrice: 45, sellPrice: 80, referencePrice: 80, stock: 28, emoji: '🍞', demand: 1 },
  { id: 'milk', name: 'Молоко', category: 'Молочное', buyPrice: 68, sellPrice: 115, referencePrice: 115, stock: 20, emoji: '🥛', demand: 1 },
  { id: 'apples', name: 'Яблоки', category: 'Фрукты', buyPrice: 95, sellPrice: 150, referencePrice: 150, stock: 16, emoji: '🍎', demand: 0.9 },
  { id: 'coffee', name: 'Кофе', category: 'Напитки', buyPrice: 280, sellPrice: 420, referencePrice: 420, stock: 10, emoji: '☕', demand: 0.7 },
]

const expandedProducts: Product[] = [
  { id: 'cheese', name: 'Сыр', category: 'Молочное', buyPrice: 190, sellPrice: 310, referencePrice: 310, stock: 0, emoji: '🧀', demand: 0.65 },
  { id: 'eggs', name: 'Яйца', category: 'Молочное', buyPrice: 110, sellPrice: 175, referencePrice: 175, stock: 0, emoji: '🥚', demand: 0.8 },
  { id: 'juice', name: 'Сок', category: 'Напитки', buyPrice: 85, sellPrice: 145, referencePrice: 145, stock: 0, emoji: '🧃', demand: 0.75 },
  { id: 'pasta', name: 'Макароны', category: 'Бакалея', buyPrice: 72, sellPrice: 125, referencePrice: 125, stock: 0, emoji: '🍝', demand: 0.7 },
]

const initialStore: Store = {
  id: 'store-1',
  name: 'Ларёк «У дороги»',
  stage: 'kiosk',
  cash: 12000,
  withdrawn: 0,
  products: initialProducts.map((product) => ({ ...product })),
  inventoryCosts: Object.fromEntries(initialProducts.map((product) => [product.id, product.stock * product.buyPrice])),
  stockCapacity: 80,
  staff: { cashier: 0, manager: 0 },
  wageDebt: 0,
  localAdsEnabled: false,
  stageUpgrades: { kiosk: 0, store: 0, network: 0 },
}

export const getPriceDemandMultiplier = (product: Product) => {
  const referencePrice = product.referencePrice ?? product.buyPrice * 1.65
  return Math.max(0.25, Math.min(1.8, (referencePrice / product.sellPrice) ** 1.5))
}

const nextStageFor = (stage: BusinessStage): BusinessStage | null =>
  stage === 'kiosk' ? 'store' : stage === 'store' ? 'network' : null

const money = (amount: number) => `${Math.round(amount).toLocaleString('ru-RU')} ₽`

const operationProfit = (operation: Operation, store: Store) => {
  if (operation.type === 'sale') {
    const cost = operation.cost || operation.items.reduce((sum, item) => {
      const product = store.products.find((entry) => entry.id === item.productId)
      return sum + item.quantity * (product?.buyPrice ?? 0)
    }, 0)
    return operation.revenue - cost
  }
  if (['expansion', 'wage', 'advertising', 'upgrade', 'outlet'].includes(operation.type)) {
    return -operation.cost
  }
  return 0
}

export const getExpansionReadiness = (
  store: Store,
  operations: Operation[],
  currentDay: number,
): ExpansionReadiness => {
  const nextStage = nextStageFor(store.stage)
  if (!nextStage) {
    return { nextStage: null, cost: 0, salesRequired: 0, salesCompleted: 0, profitRequired: 0, profitCompleted: 0, canExpand: false }
  }

  const requirements = nextStage === 'store'
    ? { cost: 30000, salesRequired: 20, profitRequired: 5000 }
    : { cost: 90000, salesRequired: 50, profitRequired: 15000 }
  const salesCompleted = operations.filter((operation) => operation.storeId === store.id && operation.type === 'sale').length
  const startDay = currentDay - 3
  const profitCompleted = startDay < 1
    ? 0
    : operations
      .filter((operation) => operation.storeId === store.id && operation.day >= startDay && operation.day < currentDay)
      .reduce((sum, operation) => sum + operationProfit(operation, store), 0)

  return {
    ...requirements,
    nextStage,
    salesCompleted,
    profitCompleted,
    canExpand: store.cash >= requirements.cost && salesCompleted >= requirements.salesRequired && profitCompleted >= requirements.profitRequired,
  }
}

const dailyCapacity = (store: Store) => {
  const baseCustomers = store.stage === 'network' ? 18 : store.stage === 'store' ? 12 : 6
  const internalImprovements = Object.values(store.stageUpgrades).reduce((sum, level) => sum + level, 0)
  return baseCustomers + store.staff.cashier * 3 + store.staff.manager * 4 + internalImprovements
}

const totalStock = (products: Product[]) => products.reduce((sum, product) => sum + product.stock, 0)

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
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

      getActiveStore: () => get().stores.find((store) => store.id === get().activeStoreId) ?? get().stores[0],

      sellRandom: () => {
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        const available = store.products.filter((product) => product.stock > 0)
        if (!available.length) return 'Нечего продавать — пополните остатки.'

        const weighted = available.map((product) => {
          const modifier = state.demandModifiers[product.id] ?? 1
          const adBoost = state.sharedAdsEnabled || store.localAdsEnabled ? 1.25 : 1
          const improvementBoost = 1 + Object.values(store.stageUpgrades).reduce((sum, level) => sum + level, 0) * 0.03
          return { product, weight: product.demand * modifier * getPriceDemandMultiplier(product) * adBoost * improvementBoost }
        })
        const total = weighted.reduce((sum, item) => sum + item.weight, 0)
        let random = Math.random() * total
        let chosen = weighted[weighted.length - 1].product
        for (const item of weighted) {
          random -= item.weight
          if (random <= 0) {
            chosen = item.product
            break
          }
        }
        const quantity = 1 + Math.floor(Math.random() * 2)
        const sold = Math.min(quantity, chosen.stock)
        const revenue = sold * chosen.sellPrice
        const averageUnitCost = store.inventoryCosts[chosen.id] / chosen.stock || chosen.buyPrice
        const cost = Math.round(sold * averageUnitCost)
        const beforeStock = Object.fromEntries(store.products.map((product) => [product.id, product.stock]))
        const updatedProducts = store.products.map((product) =>
          product.id === chosen.id ? { ...product, stock: product.stock - sold } : product,
        )
        const updatedInventoryCosts = {
          ...store.inventoryCosts,
          [chosen.id]: Math.max(0, store.inventoryCosts[chosen.id] - cost),
        }
        const afterStock = Object.fromEntries(updatedProducts.map((product) => [product.id, product.stock]))
        const cashBefore = store.cash

        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'sale',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Продажа: ${chosen.name}`,
          items: [{ productId: chosen.id, name: chosen.name, quantity: sold, amount: revenue }],
          revenue,
          cost,
          cashBefore,
          cashAfter: cashBefore + revenue,
          stockBefore: beforeStock,
          stockAfter: afterStock,
        }

        set({
          stores: state.stores.map((item) =>
            item.id === store.id ? { ...item, cash: item.cash + revenue, products: updatedProducts, inventoryCosts: updatedInventoryCosts } : item,
          ),
          operations: [operation, ...state.operations],
        })
        return `Продано ${sold} шт. «${chosen.name}» на ${revenue.toLocaleString('ru-RU')} ₽`
      },

      purchase: (productId, quantity) => {
        if (!Number.isInteger(quantity) || quantity < 1) return 'Количество должно быть целым числом больше нуля.'
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        const product = store.products.find((item) => item.id === productId)!
        if (!product) return 'Товар не найден.'
        const remainingCapacity = store.stockCapacity - totalStock(store.products)
        if (quantity > remainingCapacity) return `На складе осталось место только для ${remainingCapacity} шт.`
        const cost = quantity * product.buyPrice
        if (store.cash < cost) return `Недостаточно денег: нужно ${cost.toLocaleString('ru-RU')} ₽, доступно ${store.cash.toLocaleString('ru-RU')} ₽`

        const beforeStock = Object.fromEntries(store.products.map((item) => [item.id, item.stock]))
        const updatedProducts = store.products.map((item) =>
          item.id === productId ? { ...item, stock: item.stock + quantity } : item,
        )
        const updatedInventoryCosts = {
          ...store.inventoryCosts,
          [productId]: (store.inventoryCosts[productId] ?? 0) + cost,
        }
        const afterStock = Object.fromEntries(updatedProducts.map((item) => [item.id, item.stock]))
        const cashBefore = store.cash
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'purchase',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Ручная закупка: ${product.name}`,
          items: [{ productId, name: product.name, quantity, amount: cost }],
          revenue: 0,
          cost,
          cashBefore,
          cashAfter: cashBefore - cost,
          stockBefore: beforeStock,
          stockAfter: afterStock,
        }
        set({
          stores: state.stores.map((item) =>
            item.id === store.id ? { ...item, cash: item.cash - cost, products: updatedProducts, inventoryCosts: updatedInventoryCosts } : item,
          ),
          operations: [operation, ...state.operations],
        })
        return `Закуплено ${quantity} шт. «${product.name}» на ${cost.toLocaleString('ru-RU')} ₽`
      },

      setPrice: (productId, price) => {
        if (!Number.isFinite(price) || price <= 0) return 'Цена должна быть больше нуля.'
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        if (!store.products.some((product) => product.id === productId)) return 'Товар не найден.'
        set({
          stores: state.stores.map((item) => item.id === store.id
            ? { ...item, products: item.products.map((product) => product.id === productId ? { ...product, sellPrice: price } : product) }
            : item),
        })
        return 'Цена продажи обновлена'
      },

      hireEmployee: (role) => {
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        if (store.stage === 'kiosk') return 'Сотрудников можно нанимать после перехода к этапу «Магазин».'
        if (role === 'manager' && store.stage !== 'network') return 'Управляющие доступны только торговой сети.'
        if (store.staff[role] >= 5) return 'В этой точке уже достигнут лимит сотрудников этой должности.'
        const updatedStaff = { ...store.staff, [role]: store.staff[role] + 1 }
        const roleName = role === 'cashier' ? 'кассир' : 'управляющий'
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'staffing',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Нанят сотрудник: ${roleName}`,
          items: [],
          revenue: 0,
          cost: 0,
          cashBefore: store.cash,
          cashAfter: store.cash,
          stockBefore: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
          staffBefore: store.staff,
          staffAfter: updatedStaff,
        }
        set({
          stores: state.stores.map((item) => item.id === store.id ? { ...item, staff: updatedStaff } : item),
          operations: [operation, ...state.operations],
        })
        return `Нанят ${roleName}. Зарплата будет начисляться каждый игровой день.`
      },

      fireEmployee: (role) => {
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        if (store.staff[role] < 1) return 'Сотрудников этой должности нет.'
        const updatedStaff = { ...store.staff, [role]: store.staff[role] - 1 }
        const roleName = role === 'cashier' ? 'кассир' : 'управляющий'
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'staffing',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Уволен сотрудник: ${roleName}`,
          items: [],
          revenue: 0,
          cost: 0,
          cashBefore: store.cash,
          cashAfter: store.cash,
          stockBefore: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
          staffBefore: store.staff,
          staffAfter: updatedStaff,
        }
        set({
          stores: state.stores.map((item) => item.id === store.id ? { ...item, staff: updatedStaff } : item),
          operations: [operation, ...state.operations],
        })
        return `Уволен ${roleName}.`
      },

      setLocalAds: (enabled) => {
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        if (store.stage !== 'store') return 'Локальная реклама доступна на этапе «Магазин».'
        if (store.localAdsEnabled === enabled) return enabled ? 'Реклама уже включена.' : 'Реклама уже выключена.'
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'advertising',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: enabled ? 'Включена реклама магазина' : 'Выключена реклама магазина',
          items: [],
          revenue: 0,
          cost: 0,
          cashBefore: store.cash,
          cashAfter: store.cash,
          stockBefore: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
        }
        set({
          stores: state.stores.map((item) => item.id === store.id ? { ...item, localAdsEnabled: enabled } : item),
          operations: [operation, ...state.operations],
        })
        return enabled ? 'Реклама включена: спрос повысится, ежедневная стоимость — 250 ₽.' : 'Реклама выключена.'
      },

      setSharedAds: (enabled) => {
        const state = get()
        const headquarters = state.stores[0]
        if (!headquarters || headquarters.stage !== 'network') return 'Общая реклама доступна только торговой сети.'
        if (state.sharedAdsEnabled === enabled) return enabled ? 'Общая реклама уже включена.' : 'Общая реклама уже выключена.'
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'advertising',
          storeId: headquarters.id,
          storeName: headquarters.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: enabled ? 'Запущена общая реклама сети' : 'Остановлена общая реклама сети',
          items: [],
          revenue: 0,
          cost: 0,
          cashBefore: headquarters.cash,
          cashAfter: headquarters.cash,
          stockBefore: Object.fromEntries(headquarters.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(headquarters.products.map((item) => [item.id, item.stock])),
        }
        set({ sharedAdsEnabled: enabled, operations: [operation, ...state.operations] })
        return enabled ? 'Общая реклама включена: спрос повысится во всех точках, стоимость — 1 500 ₽ в день.' : 'Общая реклама выключена.'
      },

      buyStageUpgrade: () => {
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        const level = store.stageUpgrades[store.stage]
        if (level >= 3) return 'Все внутренние улучшения текущего этапа уже куплены.'
        const stageIndex = store.stage === 'kiosk' ? 0 : store.stage === 'store' ? 1 : 2
        const cost = [2500, 8000, 20000][stageIndex] * (level + 1)
        if (store.cash < cost) return `Для улучшения нужно ${money(cost)}, доступно ${money(store.cash)}.`
        const updatedUpgrades = { ...store.stageUpgrades, [store.stage]: level + 1 }
        const capacityIncrease = 20 + stageIndex * 10
        const updatedStore = {
          ...store,
          cash: store.cash - cost,
          stockCapacity: store.stockCapacity + capacityIncrease,
          stageUpgrades: updatedUpgrades,
        }
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'upgrade',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Внутреннее улучшение ${store.stageUpgrades[store.stage] + 1}/3`,
          items: [{ productId: 'improvement', name: 'Улучшение магазина', quantity: 1, amount: cost }],
          revenue: 0,
          cost,
          cashBefore: store.cash,
          cashAfter: updatedStore.cash,
          stockBefore: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
        }
        set({
          stores: state.stores.map((item) => item.id === store.id ? updatedStore : item),
          operations: [operation, ...state.operations],
        })
        return `Улучшение куплено: склад +${capacityIncrease} мест, спрос и поток покупателей повышены.`
      },

      openOutlet: () => {
        const state = get()
        const headquarters = state.stores[0]
        if (!headquarters || headquarters.stage !== 'network') return 'Новые торговые точки доступны после создания сети.'
        if (state.stores.length >= 5) return 'В сети уже открыты пять точек — это предел демо-версии.'
        const cost = 45000
        if (headquarters.cash < cost) return `Для открытия точки нужно ${money(cost)} в кассе управляющей точки.`
        const outletNumber = state.stores.length + 1
        const newOutlet: Store = {
          ...headquarters,
          id: `store-${crypto.randomUUID()}`,
          name: `Свежая точка · ${outletNumber}`,
          cash: 0,
          withdrawn: 0,
          products: headquarters.products.map((product) => ({ ...product, stock: 0 })),
          staff: { cashier: 0, manager: 0 },
          wageDebt: 0,
          localAdsEnabled: false,
          stageUpgrades: { kiosk: 0, store: 0, network: 0 },
          stockCapacity: 300,
        }
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'outlet',
          storeId: headquarters.id,
          storeName: headquarters.name,
          relatedStoreId: newOutlet.id,
          relatedStoreName: newOutlet.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Открыта новая точка: ${newOutlet.name}`,
          items: [],
          revenue: 0,
          cost,
          cashBefore: headquarters.cash,
          cashAfter: headquarters.cash - cost,
          stockBefore: Object.fromEntries(headquarters.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(headquarters.products.map((item) => [item.id, item.stock])),
        }
        set({
          stores: [
            ...state.stores.map((item) => item.id === headquarters.id ? { ...item, cash: item.cash - cost } : item),
            newOutlet,
          ],
          operations: [operation, ...state.operations],
        })
        return `Открыта ${newOutlet.name}. Переведите в неё товары и оборотные деньги.`
      },

      transferFromWarehouse: (productId, quantity) => {
        const state = get()
        const destination = state.stores.find((item) => item.id === state.activeStoreId)!
        const headquarters = state.stores[0]
        if (!headquarters || headquarters.stage !== 'network') return 'Центральный склад доступен только торговой сети.'
        if (!Number.isInteger(quantity) || quantity < 1) return 'Количество должно быть целым числом больше нуля.'
        const product = destination.products.find((item) => item.id === productId)
        if (!product) return 'Товар не найден в ассортименте точки.'
        const available = state.centralWarehouse[productId] ?? 0
        if (quantity > available) return `На центральном складе доступно только ${available} шт.`
        const capacity = destination.stockCapacity - totalStock(destination.products)
        if (quantity > capacity) return `В точке осталось место только для ${capacity} шт.`
        const averageUnitCost = state.centralWarehouseCosts[productId] / available || Math.round(product.buyPrice * 0.8)
        const inventoryValueMoved = Math.round(averageUnitCost * quantity)
        const beforeStock = Object.fromEntries(destination.products.map((item) => [item.id, item.stock]))
        const updatedProducts = destination.products.map((item) => item.id === productId ? { ...item, stock: item.stock + quantity } : item)
        const updatedInventoryCosts = {
          ...destination.inventoryCosts,
          [productId]: (destination.inventoryCosts[productId] ?? 0) + inventoryValueMoved,
        }
        const afterStock = Object.fromEntries(updatedProducts.map((item) => [item.id, item.stock]))
        const warehouseBefore = { ...state.centralWarehouse }
        const warehouseAfter = { ...state.centralWarehouse, [productId]: available - quantity }
        const warehouseCostsAfter = {
          ...state.centralWarehouseCosts,
          [productId]: Math.max(0, (state.centralWarehouseCosts[productId] ?? 0) - inventoryValueMoved),
        }
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'transfer',
          storeId: destination.id,
          storeName: destination.name,
          relatedStoreId: headquarters.id,
          relatedStoreName: 'Центральный склад',
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Перемещение со склада: ${product.name}`,
          items: [{ productId, name: product.name, quantity, amount: 0 }],
          revenue: 0,
          cost: 0,
          cashBefore: destination.cash,
          cashAfter: destination.cash,
          stockBefore: beforeStock,
          stockAfter: afterStock,
          warehouseBefore,
          warehouseAfter,
          inventoryValueMoved,
        }
        set({
          centralWarehouse: warehouseAfter,
          centralWarehouseCosts: warehouseCostsAfter,
          stores: state.stores.map((item) => item.id === destination.id ? { ...item, products: updatedProducts, inventoryCosts: updatedInventoryCosts } : item),
          operations: [operation, ...state.operations],
        })
        return `Перемещено ${quantity} шт. «${product.name}» со склада в ${destination.name}.`
      },

      transferBetweenStores: (productId, quantity, destinationId) => {
        const state = get()
        const source = state.stores.find((item) => item.id === state.activeStoreId)!
        const destination = state.stores.find((item) => item.id === destinationId)
        if (source.stage !== 'network' || !destination) return 'Перемещение между точками доступно только в сети.'
        if (source.id === destination.id) return 'Выберите другую точку назначения.'
        if (!Number.isInteger(quantity) || quantity < 1) return 'Количество должно быть целым числом больше нуля.'
        const sourceProduct = source.products.find((item) => item.id === productId)
        const destinationProduct = destination.products.find((item) => item.id === productId)
        if (!sourceProduct || !destinationProduct) return 'Товар недоступен в одной из точек.'
        if (sourceProduct.stock < quantity) return `В точке отправления только ${sourceProduct.stock} шт.`
        if (totalStock(destination.products) + quantity > destination.stockCapacity) return 'В точке назначения недостаточно места.'
        const averageUnitCost = source.inventoryCosts[productId] / sourceProduct.stock || sourceProduct.buyPrice
        const inventoryValueMoved = Math.round(averageUnitCost * quantity)
        const sourceBefore = Object.fromEntries(source.products.map((item) => [item.id, item.stock]))
        const destinationBefore = Object.fromEntries(destination.products.map((item) => [item.id, item.stock]))
        const sourceProducts = source.products.map((item) => item.id === productId ? { ...item, stock: item.stock - quantity } : item)
        const destinationProducts = destination.products.map((item) => item.id === productId ? { ...item, stock: item.stock + quantity } : item)
        const sourceInventoryCosts = { ...source.inventoryCosts, [productId]: Math.max(0, source.inventoryCosts[productId] - inventoryValueMoved) }
        const destinationInventoryCosts = { ...destination.inventoryCosts, [productId]: (destination.inventoryCosts[productId] ?? 0) + inventoryValueMoved }
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'transfer',
          storeId: source.id,
          storeName: source.name,
          relatedStoreId: destination.id,
          relatedStoreName: destination.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Перемещение товара в ${destination.name}`,
          items: [{ productId, name: sourceProduct.name, quantity, amount: 0 }],
          revenue: 0,
          cost: 0,
          cashBefore: source.cash,
          cashAfter: source.cash,
          stockBefore: sourceBefore,
          stockAfter: Object.fromEntries(sourceProducts.map((item) => [item.id, item.stock])),
          relatedStockBefore: destinationBefore,
          relatedStockAfter: Object.fromEntries(destinationProducts.map((item) => [item.id, item.stock])),
          inventoryValueMoved,
        }
        set({
          stores: state.stores.map((item) => item.id === source.id
            ? { ...item, products: sourceProducts, inventoryCosts: sourceInventoryCosts }
            : item.id === destination.id ? { ...item, products: destinationProducts, inventoryCosts: destinationInventoryCosts } : item),
          operations: [operation, ...state.operations],
        })
        return `Перемещено ${quantity} шт. «${sourceProduct.name}» в ${destination.name}.`
      },

      wholesalePurchase: (productId, quantity) => {
        const state = get()
        const headquarters = state.stores[0]
        if (!headquarters || headquarters.stage !== 'network') return 'Оптовые закупки доступны только торговой сети.'
        if (!Number.isInteger(quantity) || quantity < 1) return 'Количество должно быть целым числом больше нуля.'
        const product = headquarters.products.find((item) => item.id === productId)
        if (!product) return 'Товар не найден в каталоге сети.'
        const currentWarehouseStock = Object.values(state.centralWarehouse).reduce((sum, amount) => sum + amount, 0)
        if (currentWarehouseStock + quantity > state.warehouseCapacity) return `На центральном складе осталось место для ${Math.max(0, state.warehouseCapacity - currentWarehouseStock)} шт.`
        const cost = Math.round(quantity * product.buyPrice * 0.8)
        if (headquarters.cash < cost) return `Не хватает средств: оптовая партия стоит ${money(cost)}, в кассе ${money(headquarters.cash)}.`
        const warehouseBefore = { ...state.centralWarehouse }
        const warehouseAfter = { ...state.centralWarehouse, [productId]: (state.centralWarehouse[productId] ?? 0) + quantity }
        const warehouseCostsAfter = { ...state.centralWarehouseCosts, [productId]: (state.centralWarehouseCosts[productId] ?? 0) + cost }
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'wholesale',
          storeId: headquarters.id,
          storeName: headquarters.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Оптовая закупка на центральный склад: ${product.name} (скидка 20%)`,
          items: [{ productId, name: product.name, quantity, amount: cost }],
          revenue: 0,
          cost,
          cashBefore: headquarters.cash,
          cashAfter: headquarters.cash - cost,
          stockBefore: warehouseBefore,
          stockAfter: warehouseAfter,
          warehouseBefore,
          warehouseAfter,
          inventoryValueMoved: cost,
        }
        set({
          centralWarehouse: warehouseAfter,
          centralWarehouseCosts: warehouseCostsAfter,
          stores: state.stores.map((item) => item.id === headquarters.id ? { ...item, cash: item.cash - cost } : item),
          operations: [operation, ...state.operations],
        })
        return `Закуплено ${quantity} шт. «${product.name}» оптом со скидкой 20%.`
      },

      fundOutlet: (destinationId, amount) => {
        const state = get()
        const headquarters = state.stores[0]
        const destination = state.stores.find((item) => item.id === destinationId)
        if (!headquarters || headquarters.stage !== 'network' || !destination) return 'Финансирование доступно между точками торговой сети.'
        if (destination.id === headquarters.id) return 'Выберите другую точку для перевода средств.'
        if (!Number.isFinite(amount) || amount <= 0) return 'Введите сумму больше нуля.'
        if (headquarters.cash < amount) return `В кассе управляющей точки только ${money(headquarters.cash)}.`
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'funding',
          storeId: headquarters.id,
          storeName: headquarters.name,
          relatedStoreId: destination.id,
          relatedStoreName: destination.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Перевод средств в ${destination.name}`,
          items: [],
          revenue: 0,
          cost: 0,
          cashBefore: headquarters.cash,
          cashAfter: headquarters.cash - amount,
          relatedCashBefore: destination.cash,
          relatedCashAfter: destination.cash + amount,
          stockBefore: Object.fromEntries(headquarters.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(headquarters.products.map((item) => [item.id, item.stock])),
        }
        set({
          stores: state.stores.map((item) => item.id === headquarters.id
            ? { ...item, cash: item.cash - amount }
            : item.id === destination.id ? { ...item, cash: item.cash + amount } : item),
          operations: [operation, ...state.operations],
        })
        return `${money(amount)} переведено в ${destination.name}.`
      },

      withdraw: (amount) => {
        if (amount < 1) return 'Введите сумму больше нуля.'
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        if (amount > store.cash) return 'Недостаточно денег в кассе магазина.'
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'withdraw',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: 'Изъятие прибыли владельцем',
          items: [],
          revenue: 0,
          cost: amount,
          cashBefore: store.cash,
          cashAfter: store.cash - amount,
          stockBefore: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
        }
        set({
          stores: state.stores.map((item) =>
            item.id === store.id
              ? { ...item, cash: item.cash - amount, withdrawn: item.withdrawn + amount }
              : item,
          ),
          operations: [operation, ...state.operations],
          totalWithdrawn: state.totalWithdrawn + amount,
        })
        return `Вы забрали ${amount.toLocaleString('ru-RU')} ₽`
      },

      generateDay: (days) => {
        if (!Number.isInteger(days) || days < 1 || days > 90) return 'Можно смоделировать от 1 до 90 игровых дней за раз.'
        let currentState = get()
        const newOperations: Operation[] = []
        let nextDay = currentState.day
        for (let dayIndex = 0; dayIndex < days; dayIndex += 1) {
          nextDay += 1
          let sharedAdsPaidToday = false
          for (const store of [...currentState.stores]) {
            let cash = store.cash
            let products = store.products.map((product) => ({ ...product }))
            let inventoryCosts = { ...store.inventoryCosts }
            const isHeadquarters = store.id === currentState.stores[0]?.id
            const sharedCampaignDue = isHeadquarters && store.stage === 'network' && currentState.sharedAdsEnabled
            const localCampaignDue = store.stage === 'store' && store.localAdsEnabled
            const dailyAdCost = sharedCampaignDue ? 1500 : localCampaignDue ? 250 : 0
            const campaignPaid = dailyAdCost > 0 && cash >= dailyAdCost
            if (dailyAdCost > 0) {
              const cashBefore = cash
              if (campaignPaid) cash -= dailyAdCost
              newOperations.push({
                id: crypto.randomUUID(),
                type: campaignPaid ? 'advertising' : 'advertisingBlocked',
                storeId: store.id,
                storeName: store.name,
                day: nextDay,
                createdAt: new Date().toISOString(),
                description: campaignPaid
                  ? sharedCampaignDue ? 'Общая реклама торговой сети' : 'Реклама магазина'
                  : `Реклама не запущена: не хватает ${money(dailyAdCost - cash)}`,
                items: [],
                revenue: 0,
                cost: campaignPaid ? dailyAdCost : 0,
                cashBefore,
                cashAfter: cash,
                stockBefore: Object.fromEntries(products.map((item) => [item.id, item.stock])),
                stockAfter: Object.fromEntries(products.map((item) => [item.id, item.stock])),
              })
            }
            if (sharedCampaignDue) sharedAdsPaidToday = campaignPaid
            const localCampaignPaid = localCampaignDue && campaignPaid
            const campaignActive = localCampaignPaid || sharedAdsPaidToday
            const transactions = Math.ceil(dailyCapacity(store) * (campaignActive ? 1.25 : 1))
            for (let transaction = 0; transaction < transactions; transaction += 1) {
              const available = products.filter((product) => product.stock > 0)
              if (!available.length) break
              const weighted = available.map((product) => ({
                product,
                weight: product.demand * (currentState.demandModifiers[product.id] ?? 1) *
                  getPriceDemandMultiplier(product),
              }))
              const total = weighted.reduce((sum, item) => sum + item.weight, 0)
              let random = Math.random() * total
              let chosen = weighted[weighted.length - 1].product
              for (const item of weighted) {
                random -= item.weight
                if (random <= 0) {
                  chosen = item.product
                  break
                }
              }
              const quantity = 1 + Math.floor(Math.random() * 2)
              const sold = Math.min(quantity, chosen.stock)
              const revenue = sold * chosen.sellPrice
              const averageUnitCost = inventoryCosts[chosen.id] / chosen.stock || chosen.buyPrice
              const cost = Math.round(sold * averageUnitCost)
              const beforeStock = Object.fromEntries(products.map((product) => [product.id, product.stock]))
              products = products.map((product) =>
                product.id === chosen.id ? { ...product, stock: product.stock - sold } : product,
              )
              inventoryCosts = { ...inventoryCosts, [chosen.id]: Math.max(0, inventoryCosts[chosen.id] - cost) }
              const afterStock = Object.fromEntries(products.map((product) => [product.id, product.stock]))
              cash += revenue
              newOperations.push({
                id: crypto.randomUUID(),
                type: 'sale',
                storeId: store.id,
                storeName: store.name,
                day: nextDay,
                createdAt: new Date().toISOString(),
                description: `Продажа: ${chosen.name}`,
                items: [{ productId: chosen.id, name: chosen.name, quantity: sold, amount: revenue }],
                revenue,
                cost,
                cashBefore: cash - revenue,
                cashAfter: cash,
                stockBefore: beforeStock,
                stockAfter: afterStock,
              })
            }

            if (currentState.automationEnabled) {
              for (const product of products) {
                if (store.stage !== 'kiosk' && product.stock < currentState.autoThreshold) {
                  const quantity = Math.min(
                    currentState.autoQuantity,
                    Math.max(0, store.stockCapacity - totalStock(products)),
                  )
                  const cost = quantity * product.buyPrice
                  if (quantity > 0 && cash >= cost) {
                    const beforeStock = Object.fromEntries(products.map((item) => [item.id, item.stock]))
                    products = products.map((item) =>
                      item.id === product.id ? { ...item, stock: item.stock + quantity } : item,
                    )
                    inventoryCosts = { ...inventoryCosts, [product.id]: (inventoryCosts[product.id] ?? 0) + cost }
                    const afterStock = Object.fromEntries(products.map((item) => [item.id, item.stock]))
                    const cashBefore = cash
                    cash -= cost
                    newOperations.push({
                      id: crypto.randomUUID(),
                      type: 'purchase',
                      storeId: store.id,
                      storeName: store.name,
                      day: nextDay,
                      createdAt: new Date().toISOString(),
                      description: `Автозаказ: ${product.name}`,
                      items: [{ productId: product.id, name: product.name, quantity, amount: cost }],
                      revenue: 0,
                      cost,
                      cashBefore,
                      cashAfter: cash,
                      stockBefore: beforeStock,
                      stockAfter: afterStock,
                      automation: true,
                    })
                  } else {
                    const beforeStock = Object.fromEntries(products.map((item) => [item.id, item.stock]))
                    newOperations.push({
                      id: crypto.randomUUID(),
                      type: 'automationBlocked',
                      storeId: store.id,
                      storeName: store.name,
                      day: nextDay,
                      createdAt: new Date().toISOString(),
                      description: quantity < 1
                        ? `Автозаказ не выполнен: склад заполнен (${product.name})`
                        : `Автозаказ не выполнен: нужно ${money(cost)}, доступно ${money(cash)} (${product.name})`,
                      items: [],
                      revenue: 0,
                      cost: 0,
                      cashBefore: cash,
                      cashAfter: cash,
                      stockBefore: beforeStock,
                      stockAfter: beforeStock,
                      automation: true,
                    })
                  }
                }
              }
            }

            const payrollDue = store.wageDebt + store.staff.cashier * 120 + store.staff.manager * 400
            const payrollPaid = Math.min(cash, payrollDue)
            const wageDebt = payrollDue - payrollPaid
            if (payrollDue > 0) {
              const cashBefore = cash
              cash -= payrollPaid
              newOperations.push({
                id: crypto.randomUUID(),
                type: 'wage',
                storeId: store.id,
                storeName: store.name,
                day: nextDay,
                createdAt: new Date().toISOString(),
                description: wageDebt > 0 ? `Зарплата: оплачено ${money(payrollPaid)}, долг ${money(wageDebt)}` : 'Выплачена зарплата сотрудникам',
                items: [],
                revenue: 0,
                cost: payrollDue,
                cashBefore,
                cashAfter: cash,
                stockBefore: Object.fromEntries(products.map((item) => [item.id, item.stock])),
                stockAfter: Object.fromEntries(products.map((item) => [item.id, item.stock])),
              })
            }

            currentState = {
              ...currentState,
              stores: currentState.stores.map((item) =>
                item.id === store.id ? { ...item, cash, products, inventoryCosts, wageDebt } : item,
              ),
            }
          }
        }
        set({
          day: nextDay,
          stores: currentState.stores,
          operations: [...newOperations.reverse(), ...currentState.operations],
        })
        get().adaptDemand()
        return `Сгенерировано ${days} игровых дней`
      },

      expand: () => {
        const state = get()
        const active = state.stores.find((item) => item.id === state.activeStoreId)!
        const readiness = getExpansionReadiness(active, state.operations, state.day)
        if (!readiness.nextStage) return 'У этого магазина уже достигнут последний этап.'
        if (active.cash < readiness.cost) return `Для расширения нужно ${money(readiness.cost)} в кассе этой точки.`
        if (readiness.salesCompleted < readiness.salesRequired) {
          return `Нужно провести ещё ${readiness.salesRequired - readiness.salesCompleted} продаж.`
        }
        if (readiness.profitCompleted < readiness.profitRequired) {
          return `Прибыль за последние три завершённых дня должна быть не меньше ${money(readiness.profitRequired)}. Сейчас ${money(readiness.profitCompleted)}.`
        }

        const nextStage = readiness.nextStage
        const cost = readiness.cost
        const isFirstExpansion = nextStage === 'store'
        const name = isFirstExpansion ? 'Магазин «У дома»' : 'Свежая точка · Центр'
        const capacity = isFirstExpansion ? 180 : 300
        const currentProducts = isFirstExpansion
          ? [...active.products, ...expandedProducts.map((product) => ({ ...product }))]
          : active.products
        const upgradedStore: Store = {
          ...active,
          stage: nextStage,
          name,
          cash: active.cash - cost,
          products: currentProducts,
          inventoryCosts: Object.fromEntries(currentProducts.map((product) => [product.id, active.inventoryCosts[product.id] ?? 0])),
          stockCapacity: capacity,
          localAdsEnabled: false,
        }
        const newOutlet: Store | null = isFirstExpansion ? null : {
          ...upgradedStore,
          id: `store-${crypto.randomUUID()}`,
          name: 'Свежая точка · 2',
          cash: 0,
          withdrawn: 0,
          products: currentProducts.map((product) => ({ ...product, stock: 0 })),
          inventoryCosts: Object.fromEntries(currentProducts.map((product) => [product.id, 0])),
          staff: { cashier: 0, manager: 0 },
          wageDebt: 0,
          localAdsEnabled: false,
          stageUpgrades: { kiosk: 0, store: 0, network: 0 },
        }
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'expansion',
          storeId: active.id,
          storeName: name,
          relatedStoreId: newOutlet?.id,
          relatedStoreName: newOutlet?.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: isFirstExpansion
            ? 'Расширение: ларёк → магазин'
            : 'Расширение: магазин → торговая сеть, открыта вторая точка',
          items: [],
          revenue: 0,
          cost,
          cashBefore: active.cash,
          cashAfter: active.cash - cost,
          stockBefore: Object.fromEntries(active.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(currentProducts.map((item) => [item.id, item.stock])),
        }
        set({
          stores: [
            ...state.stores.map((item) => item.id === active.id ? upgradedStore : item),
            ...(newOutlet ? [newOutlet] : []),
          ],
          centralWarehouse: newOutlet ? Object.fromEntries(currentProducts.map((product) => [product.id, 0])) : state.centralWarehouse,
          centralWarehouseCosts: newOutlet ? Object.fromEntries(currentProducts.map((product) => [product.id, 0])) : state.centralWarehouseCosts,
          operations: [operation, ...state.operations],
        })
        return isFirstExpansion
          ? 'Открыт этап «Магазин»: доступны 4 новых товара, большой склад, сотрудники, автоматические заказы и реклама.'
          : 'Открыт этап «Торговая сеть»: доступны несколько точек, центральный склад, перемещения, управляющие и оптовые закупки.'
      },

      setAutomation: (enabled, threshold, quantity) =>
        set({ automationEnabled: enabled, autoThreshold: threshold, autoQuantity: quantity }),

      resetDemand: () => set({ demandModifiers: { bread: 1, milk: 1, apples: 1, coffee: 1 } }),

      selectStore: (storeId) => {
        const state = get()
        if (!state.stores.some((store) => store.id === storeId)) return 'Торговая точка не найдена.'
        set({ activeStoreId: storeId })
        return ''
      },

      adaptDemand: () => {
        const state = get()
        const activeStore = state.stores.find((store) => store.id === state.activeStoreId)!
        if (activeStore.stage === 'kiosk') return
        const nextModifiers = { ...state.demandModifiers }
        for (const product of activeStore.products) {
          const sold = state.operations
            .filter((operation) => operation.type === 'sale')
            .flatMap((operation) => operation.items)
            .filter((item) => item.productId === product.id)
            .reduce((sum, item) => sum + item.quantity, 0)
          const before = state.demandModifiers[product.id] ?? 1
          const adjustment = sold >= 20 ? 0.08 : sold > 10 ? 0.04 : sold < 5 ? -0.03 : 0
          nextModifiers[product.id] = Math.max(0.5, Math.min(1.6, before + adjustment))
        }
        set({ demandModifiers: nextModifiers })
      },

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
        centralWarehouse: {},
        centralWarehouseCosts: {},
        warehouseCapacity: 600,
        sharedAdsEnabled: false,
      }),
    }),
    {
      name: 'market-game-save-v1',
      version: 2,
      migrate: (persistedState) => {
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
      },
    },
  ),
)
