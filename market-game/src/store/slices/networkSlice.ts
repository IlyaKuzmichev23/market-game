import type { StateCreator } from 'zustand'
import type { GameState, NetworkSlice, Operation } from '../types'
import { money, totalStock } from '../helpers'

export const createNetworkSlice: StateCreator<GameState, [], [], NetworkSlice> = (set, get) => ({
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
})
