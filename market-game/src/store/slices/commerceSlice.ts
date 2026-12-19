import type { StateCreator } from 'zustand'
import type { CommerceSlice, GameState, Operation } from '../types'
import { getMaxSellPrice, totalStock } from '../helpers'

export const createCommerceSlice: StateCreator<GameState, [], [], CommerceSlice> = (set, get) => ({
      purchase: (productId, quantity) => {
        if (!Number.isInteger(quantity) || quantity < 1) return 'Количество должно быть целым числом больше нуля.'
        const state = get()
        if (state.shiftPhase === 'open') return 'Закупки доступны в подготовке до открытия смены.'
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
        if (state.shiftPhase === 'open') return 'Цены можно менять только между сменами.'
        const store = state.stores.find((item) => item.id === state.activeStoreId)!
        const product = store.products.find((item) => item.id === productId)
        if (!product) return 'Товар не найден.'
        const maxPrice = getMaxSellPrice(product)
        if (price > maxPrice) return `Максимальная цена — ${maxPrice.toLocaleString('ru-RU')} ₽ (×2 от закупочной).`
        set({
          stores: state.stores.map((item) => item.id === store.id
            ? { ...item, products: item.products.map((product) => product.id === productId ? { ...product, sellPrice: price } : product) }
            : item),
        })
        return 'Цена продажи обновлена'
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
})
