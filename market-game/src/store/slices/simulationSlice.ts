import type { StateCreator } from 'zustand'
import type { GameState, Operation, SimulationSlice, Store } from '../types'
import {
  CUSTOMER_ARRIVAL_DURATION_MS,
  dailyCapacity,
  getCustomerAvailabilityFactor,
  getDailyRent,
  getPriceDemandMultiplier,
  money,
  SHIFT_DURATION_MS,
  totalStock,
} from '../helpers'

const stockSnapshot = (store: Store) => Object.fromEntries(store.products.map((product) => [product.id, product.stock]))

const saleTime = (elapsedMs: number) => {
  const minutesAfterOpening = Math.floor((elapsedMs / SHIFT_DURATION_MS) * 600)
  const hours = 9 + Math.floor(minutesAfterOpening / 60)
  const minutes = minutesAfterOpening % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export const createSimulationSlice: StateCreator<GameState, [], [], SimulationSlice> = (set, get) => {
  const settleShift = () => {
    const state = get()
    if (state.shiftPhase !== 'open') return 'Смена уже завершена.'
    const canceledCustomers = state.pendingCustomerArrivals.length
    const operations: Operation[] = []
    let stores = state.stores.map((store) => ({ ...store, products: store.products.map((product) => ({ ...product })) }))

    stores = stores.map((store) => {
      let cash = store.cash
      let products = store.products
      let inventoryCosts = { ...store.inventoryCosts }

      if (state.automationEnabled && store.stage !== 'kiosk') {
        for (const product of products) {
          if (product.stock >= state.autoThreshold) continue
          const freeCapacity = Math.max(0, store.stockCapacity - totalStock(products))
          const quantity = Math.min(state.autoQuantity, freeCapacity)
          const cost = quantity * product.buyPrice
          const beforeStock = stockSnapshot({ ...store, products })
          if (quantity > 0 && cash >= cost) {
            products = products.map((item) => item.id === product.id ? { ...item, stock: item.stock + quantity } : item)
            inventoryCosts = { ...inventoryCosts, [product.id]: (inventoryCosts[product.id] ?? 0) + cost }
            const cashBefore = cash
            cash -= cost
            operations.push({
              id: crypto.randomUUID(),
              type: 'purchase',
              storeId: store.id,
              storeName: store.name,
              day: state.day,
              createdAt: new Date().toISOString(),
              description: `Автозаказ: ${product.name}`,
              items: [{ productId: product.id, name: product.name, quantity, amount: cost }],
              revenue: 0,
              cost,
              cashBefore,
              cashAfter: cash,
              stockBefore: beforeStock,
              stockAfter: stockSnapshot({ ...store, products }),
              automation: true,
            })
          } else {
            operations.push({
              id: crypto.randomUUID(),
              type: 'automationBlocked',
              storeId: store.id,
              storeName: store.name,
              day: state.day,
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

      const dailyWages = store.staff.cashier * 120 + store.staff.manager * 400
      const totalWagesDue = store.wageDebt + dailyWages
      const wagesPaid = Math.min(cash, totalWagesDue)
      const wageDebt = totalWagesDue - wagesPaid
      if (totalWagesDue > 0) {
        const cashBefore = cash
        cash -= wagesPaid
        operations.push({
          id: crypto.randomUUID(),
          type: 'wage',
          storeId: store.id,
          storeName: store.name,
          day: state.day,
          createdAt: new Date().toISOString(),
          description: wageDebt > 0
            ? `Зарплата: внесено ${money(wagesPaid)}, долг ${money(wageDebt)}`
            : 'Выплачена зарплата сотрудникам',
          items: [{ productId: 'wage', name: 'Зарплата за смену', quantity: 1, amount: dailyWages }],
          revenue: 0,
          cost: dailyWages,
          cashBefore,
          cashAfter: cash,
          stockBefore: stockSnapshot({ ...store, products }),
          stockAfter: stockSnapshot({ ...store, products }),
        })
      }

      const rentDue = getDailyRent(store)
      const totalRentDue = store.rentDebt + rentDue
      const rentPaid = Math.min(cash, totalRentDue)
      const rentDebt = totalRentDue - rentPaid
      const oldRentDebtPaid = Math.min(store.rentDebt, rentPaid)
      const cashBeforeRent = cash
      cash -= rentPaid
      operations.push({
        id: crypto.randomUUID(),
        type: 'rent',
        storeId: store.id,
        storeName: store.name,
        day: state.day,
        createdAt: new Date().toISOString(),
        description: rentDebt > 0
          ? `Аренда: внесено ${money(rentPaid)} из ${money(totalRentDue)}, долг ${money(rentDebt)}`
          : store.rentDebt > 0
            ? `Аренда и погашение долга: внесено ${money(rentPaid)}`
            : 'Оплачена аренда за игровой день',
        items: [
          { productId: 'rent', name: 'Аренда за игровой день', quantity: 1, amount: rentDue },
          ...(oldRentDebtPaid > 0
            ? [{ productId: 'rent-debt', name: 'Погашение долга по аренде', quantity: 1, amount: oldRentDebtPaid }]
            : []),
        ],
        revenue: 0,
        cost: rentDue,
        cashBefore: cashBeforeRent,
        cashAfter: cash,
        stockBefore: stockSnapshot({ ...store, products }),
        stockAfter: stockSnapshot({ ...store, products }),
      })

      return { ...store, cash, products, inventoryCosts, wageDebt, rentDebt }
    })

    set({
      stores,
      shiftPhase: 'closed',
      shiftElapsedMs: SHIFT_DURATION_MS,
      pendingCustomerArrivals: [],
      operations: [...operations.reverse(), ...state.operations],
    })
    if (stores.some((store) => store.stage !== 'kiosk')) get().adaptDemand()
    const canceledMessage = canceledCustomers > 0
      ? ` Не успели дойти до магазина: ${canceledCustomers}; они не засчитаны.`
      : ''
    return `Смена ${state.day} завершена. Посетителей: ${Object.values(state.shiftCustomersServedByStore).reduce((sum, count) => sum + count, 0)}.${canceledMessage}`
  }

  return {
    startShift: () => {
      const state = get()
      if (state.shiftPhase === 'open') return 'Смена уже идёт.'
      const nextDay = state.shiftPhase === 'closed' ? state.day + 1 : state.day
      let stores = state.stores.map((store) => ({ ...store }))
      const operations: Operation[] = []
      let sharedAdsActive = false
      const networkStores = stores.filter((store) => store.stage === 'network')
      const headquarters = networkStores[0]

      if (headquarters && state.sharedAdsEnabled) {
        const paid = headquarters.cash >= 1500
        const cashBefore = headquarters.cash
        if (paid) {
          stores = stores.map((store) => store.id === headquarters.id ? { ...store, cash: store.cash - 1500 } : store)
          sharedAdsActive = true
        }
        operations.push({
          id: crypto.randomUUID(),
          type: paid ? 'advertising' : 'advertisingBlocked',
          storeId: headquarters.id,
          storeName: headquarters.name,
          day: nextDay,
          createdAt: new Date().toISOString(),
          description: paid
            ? 'Общая реклама торговой сети'
            : `Общая реклама не запущена: не хватает ${money(1500 - headquarters.cash)}`,
          items: [],
          revenue: 0,
          cost: paid ? 1500 : 0,
          cashBefore,
          cashAfter: paid ? cashBefore - 1500 : cashBefore,
          stockBefore: stockSnapshot(headquarters),
          stockAfter: stockSnapshot(headquarters),
        })
      }

      const customersByStore: Record<string, number> = {}
      const servedByStore: Record<string, number> = {}
      stores = stores.map((store) => {
        let updatedStore = store
        let localAdsActive = false
        if (store.stage === 'store' && store.localAdsEnabled) {
          const paid = store.cash >= 250
          const cashBefore = store.cash
          if (paid) {
            updatedStore = { ...store, cash: store.cash - 250 }
            localAdsActive = true
          }
          operations.push({
            id: crypto.randomUUID(),
            type: paid ? 'advertising' : 'advertisingBlocked',
            storeId: store.id,
            storeName: store.name,
            day: nextDay,
            createdAt: new Date().toISOString(),
            description: paid ? 'Реклама магазина' : `Реклама не запущена: не хватает ${money(250 - store.cash)}`,
            items: [],
            revenue: 0,
            cost: paid ? 250 : 0,
            cashBefore,
            cashAfter: paid ? cashBefore - 250 : cashBefore,
            stockBefore: stockSnapshot(store),
            stockAfter: stockSnapshot(store),
          })
        }

        const stocked = updatedStore.products.filter((product) => product.stock > 0)
        const demandTotal = stocked.reduce(
          (sum, product) => sum + product.demand * (state.demandModifiers[product.id] ?? 1),
          0,
        )
        const priceDemand = demandTotal > 0
          ? stocked.reduce(
            (sum, product) => sum + product.demand * (state.demandModifiers[product.id] ?? 1) * getPriceDemandMultiplier(product),
            0,
          ) / demandTotal
          : 0
        const randomVariation = 0.7 + Math.random() * 0.6
        const campaignMultiplier = sharedAdsActive || localAdsActive ? 1.25 : 1
        customersByStore[store.id] = Math.max(0, Math.round(dailyCapacity(store) * randomVariation * priceDemand * campaignMultiplier))
        servedByStore[store.id] = 0
        return updatedStore
      })

      set({
        day: nextDay,
        stores,
        shiftPhase: 'open',
        shiftElapsedMs: 0,
        shiftCustomersByStore: customersByStore,
        shiftCustomersSpawnedByStore: Object.fromEntries(stores.map((store) => [store.id, 0])),
        shiftCustomersServedByStore: servedByStore,
        pendingCustomerArrivals: [],
        operations: [...operations.reverse(), ...state.operations],
      })
      return `Смена ${nextDay} открыта. Покупатели будут приходить в течение двух минут.`
    },
    advanceShift: (elapsedMs) => {
      const state = get()
      if (state.shiftPhase !== 'open' || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return
      const nextElapsed = Math.min(SHIFT_DURATION_MS, state.shiftElapsedMs + elapsedMs)
      const operations: Operation[] = []
      const customersServed = { ...state.shiftCustomersServedByStore }
      const customersSpawned = { ...state.shiftCustomersSpawnedByStore }
      const pendingCustomers = [...state.pendingCustomerArrivals]
      const completedCustomerIds = new Set<string>()
      const stores = state.stores.map((store) => {
        let products = store.products
        let inventoryCosts = { ...store.inventoryCosts }
        let cash = store.cash
        const target = state.shiftCustomersByStore[store.id] ?? 0
        const arrivalWindow = SHIFT_DURATION_MS - CUSTOMER_ARRIVAL_DURATION_MS
        let spawned = customersSpawned[store.id] ?? 0
        while (spawned < target) {
          const scheduledAt = Math.round(((spawned + 0.5) * arrivalWindow) / target)
          if (scheduledAt > nextElapsed) break
          spawned += 1
          pendingCustomers.push({
            id: crypto.randomUUID(),
            storeId: store.id,
            startedAtMs: scheduledAt,
            animationDelayMs: Math.max(0, nextElapsed - scheduledAt),
          })
        }
        customersSpawned[store.id] = spawned
        let served = customersServed[store.id] ?? 0
        const completedCustomers = pendingCustomers.filter((customer) =>
          customer.storeId === store.id && customer.startedAtMs + CUSTOMER_ARRIVAL_DURATION_MS <= nextElapsed,
        )

        for (const customer of completedCustomers) {
          completedCustomerIds.add(customer.id)
          served += 1
          const availableProducts = products.filter((product) => product.stock > 0)
          if (!availableProducts.length) continue
          const availability = getCustomerAvailabilityFactor(products, Math.max(1, dailyCapacity(store) * 2))
          if (Math.random() >= availability) continue
          const weighted = availableProducts.map((product) => ({
            product,
            weight: product.demand * (state.demandModifiers[product.id] ?? 1) * getPriceDemandMultiplier(product),
          }))
          const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0)
          if (totalWeight <= 0) continue
          let randomWeight = Math.random() * totalWeight
          let chosen = weighted[weighted.length - 1].product
          for (const item of weighted) {
            randomWeight -= item.weight
            if (randomWeight <= 0) {
              chosen = item.product
              break
            }
          }
          const quantity = Math.min(chosen.stock, 1 + Math.floor(Math.random() * 2))
          const revenue = quantity * chosen.sellPrice
          const unitCost = chosen.stock > 0 ? (inventoryCosts[chosen.id] ?? 0) / chosen.stock : chosen.buyPrice
          const cost = Math.round(quantity * unitCost)
          const beforeStock = stockSnapshot({ ...store, products })
          const cashBefore = cash
          products = products.map((product) => product.id === chosen.id ? { ...product, stock: product.stock - quantity } : product)
          inventoryCosts = { ...inventoryCosts, [chosen.id]: Math.max(0, (inventoryCosts[chosen.id] ?? 0) - cost) }
          cash += revenue
          operations.push({
            id: crypto.randomUUID(),
            type: 'sale',
            storeId: store.id,
            storeName: store.name,
            day: state.day,
            time: saleTime(customer.startedAtMs + CUSTOMER_ARRIVAL_DURATION_MS),
            createdAt: new Date().toISOString(),
            description: `Продажа: ${chosen.name}`,
            items: [{ productId: chosen.id, name: chosen.name, quantity, amount: revenue }],
            revenue,
            cost,
            cashBefore,
            cashAfter: cash,
            stockBefore: beforeStock,
            stockAfter: stockSnapshot({ ...store, products }),
          })
        }
        customersServed[store.id] = served
        return { ...store, cash, products, inventoryCosts }
      })

      set({
        shiftElapsedMs: nextElapsed,
        shiftCustomersSpawnedByStore: customersSpawned,
        shiftCustomersServedByStore: customersServed,
        pendingCustomerArrivals: pendingCustomers.filter((customer) => !completedCustomerIds.has(customer.id)),
        stores,
        operations: [...operations.reverse(), ...state.operations],
      })
      if (nextElapsed >= SHIFT_DURATION_MS) settleShift()
    },
    closeShift: settleShift,
    adaptDemand: () => {
      const state = get()
      if (!state.stores.some((store) => store.stage !== 'kiosk')) return
      const nextModifiers = { ...state.demandModifiers }
      const productIds = new Set(state.stores.flatMap((store) => store.products.map((product) => product.id)))
      for (const productId of productIds) {
        const sold = state.operations
          .filter((operation) => operation.type === 'sale' && operation.day === state.day)
          .flatMap((operation) => operation.items)
          .filter((item) => item.productId === productId)
          .reduce((sum, item) => sum + item.quantity, 0)
        const before = state.demandModifiers[productId] ?? 1
        const adjustment = sold >= 20 ? 0.08 : sold > 10 ? 0.04 : sold < 5 ? -0.03 : 0
        nextModifiers[productId] = Math.max(0.5, Math.min(1.6, before + adjustment))
      }
      set({ demandModifiers: nextModifiers })
    },
  }
}
