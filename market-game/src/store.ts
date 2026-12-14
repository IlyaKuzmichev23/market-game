import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type OperationType = 'sale' | 'purchase' | 'withdraw' | 'expansion'

export type Product = {
  id: string
  name: string
  category: string
  buyPrice: number
  sellPrice: number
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
  automation?: boolean
}

export type Store = {
  id: string
  name: string
  stage: 'kiosk' | 'store' | 'network'
  cash: number
  withdrawn: number
  products: Product[]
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
  getActiveStore: () => Store
  sellRandom: () => string
  purchase: (productId: string, quantity: number) => string
  withdraw: (amount: number) => string
  generateDay: (days: number) => string
  expand: () => string
  setAutomation: (enabled: boolean, threshold: number, quantity: number) => void
  resetDemand: () => void
  adaptDemand: () => void
  resetGame: () => void
}

const initialProducts: Product[] = [
  { id: 'bread', name: 'Хлеб', category: 'Выпечка', buyPrice: 45, sellPrice: 80, stock: 28, emoji: '🍞', demand: 1 },
  { id: 'milk', name: 'Молоко', category: 'Молочное', buyPrice: 68, sellPrice: 115, stock: 20, emoji: '🥛', demand: 1 },
  { id: 'apples', name: 'Яблоки', category: 'Фрукты', buyPrice: 95, sellPrice: 150, stock: 16, emoji: '🍎', demand: 0.9 },
  { id: 'coffee', name: 'Кофе', category: 'Напитки', buyPrice: 280, sellPrice: 420, stock: 10, emoji: '☕', demand: 0.7 },
]

const initialStore: Store = {
  id: 'store-1',
  name: 'Ларёк «У дороги»',
  stage: 'kiosk',
  cash: 12000,
  withdrawn: 0,
  products: initialProducts,
}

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

      getActiveStore: () => get().stores.find((store) => store.id === get().activeStoreId) ?? get().stores[0],

      sellRandom: () => {
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        const available = store.products.filter((product) => product.stock > 0)
        if (!available.length) return 'Нечего продавать — пополните остатки.'

        const weighted = available.map((product) => {
          const modifier = state.demandModifiers[product.id] ?? 1
          return { product, weight: product.demand * modifier }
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
        const beforeStock = Object.fromEntries(store.products.map((product) => [product.id, product.stock]))
        const updatedProducts = store.products.map((product) =>
          product.id === chosen.id ? { ...product, stock: product.stock - sold } : product,
        )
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
          cost: 0,
          cashBefore,
          cashAfter: cashBefore + revenue,
          stockBefore: beforeStock,
          stockAfter: afterStock,
        }

        set({
          stores: state.stores.map((item) =>
            item.id === store.id ? { ...item, cash: item.cash + revenue, products: updatedProducts } : item,
          ),
          operations: [operation, ...state.operations],
        })
        return `Продано ${sold} шт. «${chosen.name}» на ${revenue.toLocaleString('ru-RU')} ₽`
      },

      purchase: (productId, quantity) => {
        if (quantity < 1) return 'Количество должно быть больше нуля.'
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        const product = store.products.find((item) => item.id === productId)!
        const cost = quantity * product.buyPrice
        if (store.cash < cost) return `Недостаточно денег: нужно ${cost.toLocaleString('ru-RU')} ₽, доступно ${store.cash.toLocaleString('ru-RU')} ₽`

        const beforeStock = Object.fromEntries(store.products.map((item) => [item.id, item.stock]))
        const updatedProducts = store.products.map((item) =>
          item.id === productId ? { ...item, stock: item.stock + quantity } : item,
        )
        const afterStock = Object.fromEntries(updatedProducts.map((item) => [item.id, item.stock]))
        const cashBefore = store.cash
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'purchase',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Закупка: ${product.name}`,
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
            item.id === store.id ? { ...item, cash: item.cash - cost, products: updatedProducts } : item,
          ),
          operations: [operation, ...state.operations],
        })
        return `Закуплено ${quantity} шт. «${product.name}» на ${cost.toLocaleString('ru-RU')} ₽`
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
        let currentState = get()
        const newOperations: Operation[] = []
        let nextDay = currentState.day
        for (let dayIndex = 0; dayIndex < days; dayIndex += 1) {
          nextDay += 1
          for (let storeIndex = 0; storeIndex < currentState.stores.length; storeIndex += 1) {
            const store = currentState.stores[storeIndex]
            const multiplier = store.stage === 'network' ? 3 : store.stage === 'store' ? 2 : 1
            const transactions = 6 * multiplier
            let cash = store.cash
            let products = store.products.map((product) => ({ ...product }))
            for (let transaction = 0; transaction < transactions; transaction += 1) {
              const available = products.filter((product) => product.stock > 0)
              if (!available.length) break
              const weighted = available.map((product) => ({
                product,
                weight: product.demand * (currentState.demandModifiers[product.id] ?? 1),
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
              const beforeStock = Object.fromEntries(products.map((product) => [product.id, product.stock]))
              products = products.map((product) =>
                product.id === chosen.id ? { ...product, stock: product.stock - sold } : product,
              )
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
                cost: 0,
                cashBefore: cash - revenue,
                cashAfter: cash,
                stockBefore: beforeStock,
                stockAfter: afterStock,
              })
            }

            if (currentState.automationEnabled) {
              for (const product of products) {
                if (product.stock < currentState.autoThreshold) {
                  const cost = currentState.autoQuantity * product.buyPrice
                  if (cash >= cost) {
                    const beforeStock = Object.fromEntries(products.map((item) => [item.id, item.stock]))
                    products = products.map((item) =>
                      item.id === product.id ? { ...item, stock: item.stock + currentState.autoQuantity } : item,
                    )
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
                      items: [{ productId: product.id, name: product.name, quantity: currentState.autoQuantity, amount: cost }],
                      revenue: 0,
                      cost,
                      cashBefore,
                      cashAfter: cash,
                      stockBefore: beforeStock,
                      stockAfter: afterStock,
                      automation: true,
                    })
                  }
                }
              }
            }
            currentState = {
              ...currentState,
              stores: currentState.stores.map((item) =>
                item.id === store.id ? { ...item, cash, products } : item,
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
        let cost = 0
        let name = ''
        let stage: Store['stage'] = active.stage
        let nextStores = state.stores
        if (active.stage === 'kiosk') {
          cost = 30000
          name = 'Магазин «У дома»'
          stage = 'store'
          if (active.cash < cost) return `Для открытия магазина нужно накопить ${cost.toLocaleString('ru-RU')} ₽`
          nextStores = state.stores.map((item) =>
            item.id === active.id ? { ...item, stage, name, cash: item.cash - cost } : item,
          )
        } else if (active.stage === 'store') {
          cost = 90000
          name = 'Сеть «Свежая точка»'
          stage = 'network'
          if (active.cash < cost) return `Для открытия сети нужно накопить ${cost.toLocaleString('ru-RU')} ₽`
          nextStores = state.stores.map((item) =>
            item.id === active.id
              ? { ...item, stage, name, cash: item.cash - cost }
              : item,
          )
        } else {
          return 'У этого магазина уже достигнут последний этап.'
        }
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'expansion',
          storeId: active.id,
          storeName: name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: `Расширение: ${active.name} → ${name}`,
          items: [],
          revenue: 0,
          cost,
          cashBefore: active.cash,
          cashAfter: active.cash - cost,
          stockBefore: Object.fromEntries(active.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(active.products.map((item) => [item.id, item.stock])),
        }
        set({ stores: nextStores, operations: [operation, ...state.operations] })
        return stage === 'store' ? 'Открыт полноценный магазин' : 'Открыта торговая сеть'
      },

      setAutomation: (enabled, threshold, quantity) =>
        set({ automationEnabled: enabled, autoThreshold: threshold, autoQuantity: quantity }),

      resetDemand: () => set({ demandModifiers: { bread: 1, milk: 1, apples: 1, coffee: 1 } }),

      adaptDemand: () => {
        const state = get()
        const nextModifiers = { ...state.demandModifiers }
        for (const product of state.stores.find((store) => store.id === state.activeStoreId)!.products) {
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
        stores: [initialStore],
        activeStoreId: 'store-1',
        operations: [],
        demandModifiers: { bread: 1, milk: 1, apples: 1, coffee: 1 },
        automationEnabled: true,
        autoThreshold: 8,
        autoQuantity: 12,
        totalWithdrawn: 0,
      }),
    }),
    { name: 'market-game-save-v1' },
  ),
)
