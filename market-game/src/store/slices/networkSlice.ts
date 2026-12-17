import type { StateCreator } from 'zustand'
import type { GameState, NetworkSlice, Operation } from '../types'
import { money, totalStock } from '../helpers'

export const createNetworkSlice: StateCreator<GameState, [], [], NetworkSlice> = (set, get) => ({
  wholesalePurchase: (productId, quantity) => {
    const state = get()
    const store = state.stores.find((item) => item.id === state.activeStoreId)
    if (!store || store.stage !== 'network') return 'Оптовые закупки доступны только супермаркету.'
    if (!Number.isInteger(quantity) || quantity < 1) return 'Количество должно быть целым числом больше нуля.'
    const product = store.products.find((item) => item.id === productId)
    if (!product) return 'Товар не найден в ассортименте магазина.'
    const capacity = store.stockCapacity - totalStock(store.products)
    if (quantity > capacity) return `На складе осталось место только для ${capacity} шт.`
    const cost = Math.round(quantity * product.buyPrice * 0.8)
    if (store.cash < cost) return `Не хватает средств: оптовая партия стоит ${money(cost)}, в кассе ${money(store.cash)}.`

    const beforeStock = Object.fromEntries(store.products.map((item) => [item.id, item.stock]))
    const updatedProducts = store.products.map((item) =>
      item.id === productId ? { ...item, stock: item.stock + quantity } : item,
    )
    const updatedInventoryCosts = {
      ...store.inventoryCosts,
      [productId]: (store.inventoryCosts[productId] ?? 0) + cost,
    }
    const operation: Operation = {
      id: crypto.randomUUID(),
      type: 'wholesale',
      storeId: store.id,
      storeName: store.name,
      day: state.day,
      createdAt: new Date().toISOString(),
      description: `Оптовая закупка: ${product.name} (скидка 20%)`,
      items: [{ productId, name: product.name, quantity, amount: cost }],
      revenue: 0,
      cost,
      cashBefore: store.cash,
      cashAfter: store.cash - cost,
      stockBefore: beforeStock,
      stockAfter: Object.fromEntries(updatedProducts.map((item) => [item.id, item.stock])),
    }
    set({
      stores: state.stores.map((item) => item.id === store.id
        ? { ...item, cash: item.cash - cost, products: updatedProducts, inventoryCosts: updatedInventoryCosts }
        : item),
      operations: [operation, ...state.operations],
    })
    return `Закуплено ${quantity} шт. «${product.name}» оптом со скидкой 20%.`
  },
})
