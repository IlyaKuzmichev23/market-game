import type { StateCreator } from 'zustand'
import type { GameState, Operation, SimulationSlice } from '../types'
import { dailyCapacity, getCustomerAvailabilityFactor, getDailyRent, getPriceDemandMultiplier, money, totalStock } from '../helpers'

export const createSimulationSlice: StateCreator<GameState, [], [], SimulationSlice> = (set, get) => ({
      generateDay: (days) => {
        if (!Number.isInteger(days) || days < 1 || days > 90) return 'Можно смоделировать от 1 до 90 игровых дней за раз.'
        let currentState = get()
        const newOperations: Operation[] = []
        let nextDay = currentState.day
        let activeStoreCustomers = 0
        for (let dayIndex = 0; dayIndex < days; dayIndex += 1) {
          nextDay += 1
          let supermarketAdsPaidToday = false
          for (const store of [...currentState.stores]) {
            let cash = store.cash
            let products = store.products.map((product) => ({ ...product }))
            let inventoryCosts = { ...store.inventoryCosts }
            const supermarketCampaignDue = store.stage === 'network' && currentState.supermarketAdsEnabled
            const localCampaignDue = store.stage === 'store' && store.localAdsEnabled
            const dailyAdCost = supermarketCampaignDue ? 1500 : localCampaignDue ? 250 : 0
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
                  ? supermarketCampaignDue ? 'Реклама супермаркета' : 'Реклама магазина'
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
            if (supermarketCampaignDue) supermarketAdsPaidToday = campaignPaid
            const localCampaignPaid = localCampaignDue && campaignPaid
            const campaignActive = localCampaignPaid || supermarketAdsPaidToday
            const dailyDemandVariation = 0.7 + Math.random() * 0.6
            const stockedProducts = products.filter((product) => product.stock > 0)
            const totalProductDemand = stockedProducts.reduce(
              (sum, product) => sum + product.demand * (currentState.demandModifiers[product.id] ?? 1),
              0,
            )
            const priceDemand = totalProductDemand > 0
              ? stockedProducts.reduce((sum, product) => {
                const demand = product.demand * (currentState.demandModifiers[product.id] ?? 1)
                return sum + demand * getPriceDemandMultiplier(product)
              }, 0) / totalProductDemand
              : 0
            const potentialCustomers = Math.max(0, Math.round(
              dailyCapacity(store) * dailyDemandVariation * (campaignActive ? 1.25 : 1) * priceDemand,
            ))
            const intervalsPerDay = 8
            for (let interval = 0; interval < intervalsPerDay; interval += 1) {
              const arrivals = Math.floor(((interval + 1) * potentialCustomers) / intervalsPerDay) -
                Math.floor((interval * potentialCustomers) / intervalsPerDay)
              for (let arrival = 0; arrival < arrivals; arrival += 1) {
                const available = products.filter((product) => product.stock > 0)
                if (!available.length) break
                const availability = getCustomerAvailabilityFactor(products, potentialCustomers * 2)
                if (Math.random() >= availability) continue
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
                  time: `${String(9 + interval).padStart(2, '0')}:00`,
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
                if (store.id === currentState.activeStoreId) activeStoreCustomers += 1
              }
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

            const rentDue = getDailyRent(store)
            const totalRentDue = store.rentDebt + rentDue
            const rentPaid = Math.min(cash, totalRentDue)
            const rentDebt = totalRentDue - rentPaid
            const oldRentDebtPaid = Math.min(store.rentDebt, rentPaid)
            const rentCashBefore = cash
            cash -= rentPaid
            newOperations.push({
              id: crypto.randomUUID(),
              type: 'rent',
              storeId: store.id,
              storeName: store.name,
              day: nextDay,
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
              cashBefore: rentCashBefore,
              cashAfter: cash,
              stockBefore: Object.fromEntries(products.map((item) => [item.id, item.stock])),
              stockAfter: Object.fromEntries(products.map((item) => [item.id, item.stock])),
            })

            currentState = {
              ...currentState,
              stores: currentState.stores.map((item) =>
                item.id === store.id ? { ...item, cash, products, inventoryCosts, wageDebt, rentDebt } : item,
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
        return `Сгенерировано ${days} игровых дней · покупателей в выбранной точке: ${activeStoreCustomers}`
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
})
