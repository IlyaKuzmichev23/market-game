import { useMemo, useState } from 'react'
import { BarChart3, Bell, Box, ChevronRight, CircleDollarSign, History, LayoutDashboard, PackagePlus, Search, Settings2, Store as StoreIcon, TrendingUp, Users, X, Zap } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useGameStore } from './store'
import type { Operation } from './store'
import './App.css'

function App() {
  const [tab, setTab] = useState<'dashboard' | 'products' | 'operations' | 'development'>('dashboard')
  const [notice, setNotice] = useState('')
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [search, setSearch] = useState('')
  const [operationFilter, setOperationFilter] = useState<'all' | Operation['type']>('all')
  const [selectedOperation, setSelectedOperation] = useState<Operation | null>(null)
  const [purchaseQuantities, setPurchaseQuantities] = useState<Record<string, number>>({})
  const state = useGameStore()
  const [autoDraft, setAutoDraft] = useState(() => ({
    enabled: state.automationEnabled,
    threshold: state.autoThreshold,
    quantity: state.autoQuantity,
  }))
  const store = state.stores.find((item) => item.id === state.activeStoreId)!

  const notify = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3000)
  }

  const periodOperations = state.operations.filter((operation) => operation.storeId === store.id)
  const revenue = periodOperations.reduce((sum, operation) => sum + operation.revenue, 0)
  const purchaseCosts = periodOperations.reduce((sum, operation) => sum + (operation.type === 'purchase' ? operation.cost : 0), 0)
  const expansionCosts = periodOperations.reduce((sum, operation) => sum + (operation.type === 'expansion' ? operation.cost : 0), 0)
  const profit = revenue - purchaseCosts - expansionCosts
  const stockValue = store.products.reduce((sum, product) => sum + product.stock * product.buyPrice, 0)

  const chartData = useMemo(() => {
    const result: { day: number; revenue: number }[] = []
    for (let day = 1; day <= state.day; day += 1) {
      result.push({
        day,
        revenue: state.operations
          .filter((operation) => operation.day === day && operation.storeId === store.id)
          .reduce((sum, operation) => sum + operation.revenue, 0),
      })
    }
    return result.slice(-14)
  }, [state.day, state.operations, store.id])

  const stageIndex = store.stage === 'kiosk' ? 0 : store.stage === 'store' ? 1 : 2
  const stages = [
    { name: 'Ларёк', description: 'Начальный этап' },
    { name: 'Магазин', description: 'Нужно 30 000 ₽' },
    { name: 'Сеть', description: 'Нужно 90 000 ₽' },
  ]
  const filteredOperations = periodOperations.filter((operation) => {
    const matchesType = operationFilter === 'all' || operation.type === operationFilter
    const matchesSearch = search === '' || operation.description.toLowerCase().includes(search.toLowerCase()) ||
      operation.items.some((item) => item.name.toLowerCase().includes(search.toLowerCase()))
    return matchesType && matchesSearch
  })

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><StoreIcon size={21} /></div><div><strong>МАРКЕТ</strong><span>твоё дело</span></div></div>
        <nav>
          <button className={tab === 'dashboard' ? 'active' : ''} onClick={() => setTab('dashboard')}><LayoutDashboard size={19} /> Обзор</button>
          <button className={tab === 'products' ? 'active' : ''} onClick={() => setTab('products')}><Box size={19} /> Товары</button>
          <button className={tab === 'operations' ? 'active' : ''} onClick={() => setTab('operations')}><History size={19} /> Операции</button>
          <button className={tab === 'development' ? 'active' : ''} onClick={() => setTab('development')}><TrendingUp size={19} /> Развитие</button>
        </nav>
        <div className="day-card"><span>Игровой день</span><strong>{state.day}</strong><div className="day-progress"><i style={{ width: `${((state.day % 7) / 7) * 100}%` }} /></div></div>
      </aside>

      <main>
        <header className="topbar">
          <div><p>ДЕНЬ {state.day} · {store.name}</p><h1>{tab === 'dashboard' ? 'Обзор бизнеса' : tab === 'products' ? 'Товары и склад' : tab === 'operations' ? 'Журнал операций' : 'Развитие сети'}</h1></div>
          <div className="top-actions"><button className="icon-button" aria-label="Уведомления"><Bell size={19} /><i /></button><div className="cash-pill"><span>Касса магазина</span><strong>{store.cash.toLocaleString('ru-RU')} ₽</strong></div></div>
        </header>

        {notice && <div className="toast">{notice}</div>}

        {tab === 'dashboard' && (
          <div className="content">
            <section className="metrics">
              <article><div className="metric-icon green"><CircleDollarSign size={20} /></div><span>Выручка за всё время</span><strong>{revenue.toLocaleString('ru-RU')} ₽</strong><small>Продажи в этом магазине</small></article>
              <article><div className="metric-icon orange"><Box size={20} /></div><span>Стоимость остатков</span><strong>{stockValue.toLocaleString('ru-RU')} ₽</strong><small>{store.products.reduce((sum, product) => sum + product.stock, 0)} единиц товара</small></article>
              <article><div className="metric-icon blue"><TrendingUp size={20} /></div><span>Прибыль</span><strong>{profit.toLocaleString('ru-RU')} ₽</strong><small>Выручка − закупки − расширения</small></article>
              <article><div className="metric-icon purple"><Users size={20} /></div><span>Забрал себе</span><strong>{store.withdrawn.toLocaleString('ru-RU')} ₽</strong><small>Не входит в кассу магазина</small></article>
            </section>
            <div className="dashboard-grid">
              <section className="panel store-panel">
                <div className="panel-heading"><div><span>ВАШ МАГАЗИН</span><h2>{store.name}</h2></div><span className="status"><i /> Работает</span></div>
                <div className={`shop-visual ${store.stage}`}>
                  <div className="awning">{store.stage === 'kiosk' ? 'ЛАРЁК' : store.stage === 'store' ? 'МАГАЗИН' : 'СЕТЬ'}</div>
                  <div className="shop-building"><div className="roof" /><div className="window left"><span>🥛</span><span>🍞</span></div><div className="door"><i /><b /></div><div className="window right"><span>☕</span><span>🍎</span></div></div>
                  <div className="people"><i className="person one" /><i className="person two" /><i className="person three" /></div>
                </div>
                <div className="store-actions"><button className="primary" onClick={() => notify(state.sellRandom())}><Users size={17} /> Продать покупателю</button><button onClick={() => notify(state.generateDay(1))}><Zap size={17} /> Следующий день</button></div>
              </section>
              <section className="panel chart-panel">
                <div className="panel-heading"><div><span>ДИНАМИКА</span><h2>Выручка по дням</h2></div><BarChart3 size={19} /></div>
                <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#df5e39" stopOpacity={0.28}/><stop offset="95%" stopColor="#df5e39" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece8e1" /><XAxis dataKey="day" tickFormatter={(value) => `Д${value}`} axisLine={false} tickLine={false} tick={{ fill: '#9a948b', fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#9a948b', fontSize: 11 }} width={38} /><Tooltip formatter={(value) => [`${Number(value).toLocaleString('ru-RU')} ₽`, 'Выручка']} /><Area type="monotone" dataKey="revenue" stroke="#df5e39" strokeWidth={2.5} fill="url(#colorRevenue)" /></AreaChart></ResponsiveContainer></div>
                <div className="chart-footer"><span>Доход сегодня</span><strong>{periodOperations.filter((operation) => operation.day === state.day).reduce((sum, item) => sum + item.revenue, 0).toLocaleString('ru-RU')} ₽</strong></div>
              </section>
            </div>
            <div className="bottom-grid">
              <section className="panel"><div className="panel-heading"><div><span>БЫСТРЫЕ ДЕЙСТВИЯ</span><h2>Управление кассой</h2></div></div><div className="withdraw-box"><div><span>Доступно владельцу</span><strong>{store.cash.toLocaleString('ru-RU')} ₽</strong></div><input type="number" min="1" placeholder="Сумма" value={withdrawAmount} onChange={(event) => setWithdrawAmount(event.target.value)} /><button onClick={() => { notify(state.withdraw(Number(withdrawAmount))); setWithdrawAmount('') }}>Забрать себе</button></div></section>
              <section className="panel automation-mini"><div className="panel-heading"><div><span>АВТОМАТИЗАЦИЯ</span><h2>Заказ при остатке</h2></div><Settings2 size={18} /></div><p>{state.automationEnabled ? `При остатке ниже ${state.autoThreshold} шт. заказать по ${state.autoQuantity} шт.` : 'Автозаказ отключён'}</p><button onClick={() => setTab('development')}>Настроить <ChevronRight size={16} /></button></section>
            </div>
          </div>
        )}

        {tab === 'products' && (
          <div className="content">
            <div className="section-toolbar"><div className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск товара" /></div><button className="generate-button" onClick={() => notify(state.generateDay(3))}><Zap size={17} /> Сгенерировать 3 дня</button></div>
            <section className="panel table-panel"><table><thead><tr><th>Товар</th><th>Закупка</th><th>Цена продажи</th><th>Остаток</th><th>Спрос</th><th>Закупить</th></tr></thead><tbody>
              {store.products.filter((product) => product.name.toLowerCase().includes(search.toLowerCase())).map((product) => (
                <tr key={product.id}><td><div className="product-name"><span>{product.emoji}</span><div><strong>{product.name}</strong><small>{product.category}</small></div></div></td><td>{product.buyPrice} ₽</td><td><strong>{product.sellPrice} ₽</strong></td><td><span className={`stock ${product.stock < 8 ? 'low' : ''}`}>{product.stock} шт.</span></td><td><span className="demand">{Math.round((product.demand * (state.demandModifiers[product.id] ?? 1)) * 100)}%</span></td><td><div className="purchase-control"><input type="number" min="1" value={purchaseQuantities[product.id] ?? 10} onChange={(event) => setPurchaseQuantities({ ...purchaseQuantities, [product.id]: Number(event.target.value) })} /><button onClick={() => notify(state.purchase(product.id, purchaseQuantities[product.id] ?? 10))}><PackagePlus size={16} /></button></div></td></tr>
              ))}
            </tbody></table></section>
          </div>
        )}

        {tab === 'operations' && (
          <div className="content">
            <div className="section-toolbar operations-toolbar"><div className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск операций" /></div><div className="filter-tabs">{(['all', 'sale', 'purchase', 'withdraw', 'expansion'] as const).map((filter) => <button key={filter} className={operationFilter === filter ? 'active' : ''} onClick={() => setOperationFilter(filter)}>{filter === 'all' ? 'Все' : filter === 'sale' ? 'Продажи' : filter === 'purchase' ? 'Закупки' : filter === 'withdraw' ? 'Изъятия' : 'Расширение'}</button>)}</div></div>
            <section className="panel table-panel"><table><thead><tr><th>Операция</th><th>День</th><th>Товары</th><th>Сумма</th><th>Касса после</th><th></th></tr></thead><tbody>
              {filteredOperations.map((operation) => (
                <tr key={operation.id}><td><div className="operation-name"><span className={`operation-dot ${operation.type}`}>{operation.type === 'sale' ? '+' : operation.type === 'purchase' ? '−' : operation.type === 'withdraw' ? '↗' : '🏪'}</span><div><strong>{operation.description}</strong><small>{operation.automation ? 'Автоматизация сработала' : operation.storeName}</small></div></div></td><td>День {operation.day}</td><td>{operation.items.length ? operation.items.map((item) => `${item.name} × ${item.quantity}`).join(', ') : '—'}</td><td><strong className={operation.revenue ? 'positive' : 'negative'}>{operation.revenue ? '+' : '−'}{(operation.revenue || operation.cost).toLocaleString('ru-RU')} ₽</strong></td><td>{operation.cashAfter.toLocaleString('ru-RU')} ₽</td><td><button className="row-button" onClick={() => setSelectedOperation(operation)}><ChevronRight size={17} /></button></td></tr>
              ))}
            </tbody></table>{!filteredOperations.length && <div className="empty-state">Операций пока нет</div>}</section>
          </div>
        )}

        {tab === 'development' && (
          <div className="content">
            <section className="panel stages-panel"><div className="panel-heading"><div><span>ЭТАПЫ РАЗВИТИЯ</span><h2>От ларька к торговой сети</h2></div></div><div className="stages">{stages.map((stage, index) => <div key={stage.name} className={`stage ${index === stageIndex ? 'current' : ''} ${index < stageIndex ? 'done' : ''}`}><div className="stage-number">{index < stageIndex ? '✓' : index + 1}</div><strong>{stage.name}</strong><span>{index === stageIndex ? 'Текущий этап' : stage.description}</span>{index < stages.length - 1 && <ChevronRight className="stage-arrow" size={18} />}</div>)}</div>{stageIndex < 2 ? <div className="expand-row"><div><strong>{stageIndex === 0 ? 'Открыть магазин' : 'Создать сеть точек'}</strong><span>Стоимость: {(stageIndex === 0 ? 30000 : 90000).toLocaleString('ru-RU')} ₽</span></div><button onClick={() => notify(state.expand())}>Расширить бизнес</button></div> : <div className="expanded-notice"><Zap size={18} /> Максимальный этап достигнут. Спрос создаётся быстрее.</div>}</section>
            <div className="development-grid">
              <section className="panel automation-panel"><div className="panel-heading"><div><span>ПРАВИЛО АВТОМАТИЗАЦИИ</span><h2>Автозаказ товаров</h2></div><Settings2 size={18} /></div><label className="switch-row"><div><strong>Включить автозаказ</strong><span>Покупка выполняется при генерации дня</span></div><input type="checkbox" checked={autoDraft.enabled} onChange={(event) => setAutoDraft({ ...autoDraft, enabled: event.target.checked })} /></label><div className="settings-row"><label>Заказать, если остаток ниже<input type="number" min="1" value={autoDraft.threshold} onChange={(event) => setAutoDraft({ ...autoDraft, threshold: Number(event.target.value) })} /><span>шт.</span></label><label>Количество в заказе<input type="number" min="1" value={autoDraft.quantity} onChange={(event) => setAutoDraft({ ...autoDraft, quantity: Number(event.target.value) })} /><span>шт.</span></label></div><button className="save-settings" onClick={() => { state.setAutomation(autoDraft.enabled, autoDraft.threshold, autoDraft.quantity); notify('Правило автозаказа сохранено') }}>Сохранить правило</button></section>
              <section className="panel demand-panel"><div className="panel-heading"><div><span>АДАПТАЦИЯ СПРОСА</span><h2>На основе продаж</h2></div><TrendingUp size={18} /></div><p>Система учитывает накопленные продажи и плавно меняет вероятность покупки товаров. Уже проведённые операции не меняются.</p><div className="demand-list">{store.products.map((product) => <div key={product.id}><span>{product.emoji} {product.name}</span><strong>×{(state.demandModifiers[product.id] ?? 1).toFixed(2)}</strong></div>)}</div><div className="demand-actions"><button onClick={() => { state.adaptDemand(); notify('Спрос адаптирован по накопленным продажам') }}>Адаптировать сейчас</button><button onClick={() => { state.resetDemand(); notify('Параметры спроса сброшены') }}>Сбросить</button></div></section>
            </div>
            <button className="reset-game" onClick={() => { if (window.confirm('Начать игру заново?')) state.resetGame() }}>Сбросить весь прогресс</button>
          </div>
        )}
      </main>

      {selectedOperation && <div className="modal-backdrop" onMouseDown={() => setSelectedOperation(null)}><div className="modal" onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" onClick={() => setSelectedOperation(null)}><X size={18} /></button><span className="modal-label">ПОДРОБНОСТИ ОПЕРАЦИИ</span><h2>{selectedOperation.description}</h2><div className="operation-summary"><div><span>До операции</span><strong>{selectedOperation.cashBefore.toLocaleString('ru-RU')} ₽</strong></div><ChevronRight size={18} /><div><span>После операции</span><strong>{selectedOperation.cashAfter.toLocaleString('ru-RU')} ₽</strong></div></div><div className="stock-changes"><h3>Изменение остатков</h3>{Object.entries(selectedOperation.stockAfter).map(([id, stock]) => { const product = store.products.find((item) => item.id === id); const before = selectedOperation.stockBefore[id] ?? 0; return <div key={id}><span>{product?.emoji} {product?.name}</span><strong>{before} → {stock}</strong></div> })}</div><div className="modal-meta"><span>День {selectedOperation.day}</span><span>{selectedOperation.storeName}</span></div></div></div>}
    </div>
  )
}

export default App
