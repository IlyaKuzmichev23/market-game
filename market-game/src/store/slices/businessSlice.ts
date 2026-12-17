import type { StateCreator } from 'zustand'
import type { BusinessSlice, GameState, Operation, Store } from '../types'
import { expandedProducts } from '../data'
import { getExpansionReadiness, money } from '../helpers'

export const createBusinessSlice: StateCreator<GameState, [], [], BusinessSlice> = (set, get) => ({
      hireEmployee: (role) => {
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        if (store.stage === 'kiosk') return 'Сотрудников можно нанимать после перехода к этапу «Магазин».'
        if (role === 'manager' && store.stage !== 'network') return 'Управляющие доступны только супермаркету.'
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
      setSupermarketAds: (enabled) => {
        const state = get()
        const store = state.stores.find((item) => item.id === state.activeStoreId)
        if (!store || store.stage !== 'network') return 'Реклама супермаркета доступна только на финальном этапе.'
        if (state.supermarketAdsEnabled === enabled) return enabled ? 'Реклама уже включена.' : 'Реклама уже выключена.'
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'advertising',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: enabled ? 'Запущена реклама супермаркета' : 'Остановлена реклама супермаркета',
          items: [],
          revenue: 0,
          cost: 0,
          cashBefore: store.cash,
          cashAfter: store.cash,
          stockBefore: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(store.products.map((item) => [item.id, item.stock])),
        }
        set({ supermarketAdsEnabled: enabled, operations: [operation, ...state.operations] })
        return enabled ? 'Реклама супермаркета включена: спрос повысится, стоимость — 1 500 ₽ в день.' : 'Реклама супермаркета выключена.'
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
        const name = isFirstExpansion ? 'Магазин «У дома»' : 'Супермаркет «У дома»'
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
        const operation: Operation = {
          id: crypto.randomUUID(),
          type: 'expansion',
          storeId: active.id,
          storeName: name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: isFirstExpansion
            ? 'Расширение: ларёк → магазин'
            : 'Расширение: магазин → супермаркет',
          items: [],
          revenue: 0,
          cost,
          cashBefore: active.cash,
          cashAfter: active.cash - cost,
          stockBefore: Object.fromEntries(active.products.map((item) => [item.id, item.stock])),
          stockAfter: Object.fromEntries(currentProducts.map((item) => [item.id, item.stock])),
        }
        set({
          stores: state.stores.map((item) => item.id === active.id ? upgradedStore : item),
          operations: [operation, ...state.operations],
        })
        return isFirstExpansion
          ? 'Открыт этап «Магазин»: доступны 4 новых товара, большой склад, сотрудники, автоматические заказы и реклама.'
          : 'Открыт этап «Супермаркет»: доступны управляющие, оптовые закупки со скидкой 20% и расширенная аналитика.'
      },
})
