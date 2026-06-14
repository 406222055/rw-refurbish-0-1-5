const state = {
  dashboard: null,
  statusFilter: 'all',
  pendingSubmit: null,
  currentRole: 'operator'
};

const money = new Intl.NumberFormat('zh-CN', {
  style: 'currency',
  currency: 'CNY',
  maximumFractionDigits: 0
});

const els = {
  statusFilter: document.querySelector('#statusFilter'),
  roleSwitch: document.querySelector('#roleSwitch'),
  refreshBtn: document.querySelector('#refreshBtn'),
  intakeForm: document.querySelector('#intakeForm'),
  formMessage: document.querySelector('#formMessage'),
  orderList: document.querySelector('#orderList'),
  totalOrders: document.querySelector('#totalOrders'),
  pendingDiagnosis: document.querySelector('#pendingDiagnosis'),
  inRefurbishment: document.querySelector('#inRefurbishment'),
  readyCount: document.querySelector('#readyCount'),
  quotedAmount: document.querySelector('#quotedAmount'),
  grossProfit: document.querySelector('#grossProfit'),
  actionDialog: document.querySelector('#actionDialog'),
  actionForm: document.querySelector('#actionForm'),
  closeDialogBtn: document.querySelector('#closeDialogBtn'),
  dialogCancelBtn: document.querySelector('#dialogCancelBtn'),
  dialogTitle: document.querySelector('#dialogTitle'),
  dialogBody: document.querySelector('#dialogBody'),
  dialogSubmitBtn: document.querySelector('#dialogSubmitBtn'),
  printDialog: document.querySelector('#printDialog'),
  printDialogTitle: document.querySelector('#printDialogTitle'),
  printContent: document.querySelector('#printContent'),
  printBtn: document.querySelector('#printBtn'),
  closePrintBtn: document.querySelector('#closePrintBtn')
};

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || '请求失败');
  }
  return data;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function badgeClass(order) {
  if (['delivered', 'ready'].includes(order.status)) return 'done';
  if (['intake', 'quoted', 'approved'].includes(order.status)) return 'warning';
  if (order.status === 'cancelled') return 'danger';
  return '';
}

function canPrint(order) {
  if (state.currentRole === 'admin') return true;
  return ['ready', 'delivered'].includes(order.status);
}

function shouldShowPrintBtn(order) {
  if (state.currentRole === 'admin') return true;
  return ['ready', 'delivered'].includes(order.status);
}

async function loadDashboard() {
  state.dashboard = await request('/api/dashboard');
  render();
}

function renderStatusOptions() {
  const current = state.statusFilter;
  els.statusFilter.innerHTML = [
    '<option value="all">全部状态</option>',
    ...Object.entries(state.dashboard.statuses).map(([value, label]) => `<option value="${value}">${label}</option>`)
  ].join('');
  els.statusFilter.value = current;
}

function renderStats() {
  const stats = state.dashboard.stats;
  els.totalOrders.textContent = stats.total;
  els.pendingDiagnosis.textContent = stats.pendingDiagnosis;
  els.inRefurbishment.textContent = stats.inRefurbishment;
  els.readyCount.textContent = stats.ready;
  els.quotedAmount.textContent = money.format(stats.quotedAmount);
  els.grossProfit.textContent = money.format(stats.grossProfit);
}

function renderOrders() {
  const orders = state.dashboard.orders.filter(order => {
    return state.statusFilter === 'all' || order.status === state.statusFilter;
  });

  if (!orders.length) {
    els.orderList.innerHTML = '<div class="empty">当前筛选下没有工单</div>';
    return;
  }

  els.orderList.innerHTML = orders.map(order => {
    const quote = order.quote;
    const qcText = order.qualityCheck
      ? `${order.qualityCheck.result === 'pass' ? '质检通过' : '质检退回'}：${escapeHtml(order.qualityCheck.notes || '无备注')}`
      : '尚未质检';
    const refurbishText = order.refurbishments.length
      ? order.refurbishments.map(item => `${escapeHtml(item.operator)} ${escapeHtml(item.content)} (${item.hours}h)`).join('；')
      : '尚未记录翻新动作';

    return `
      <article class="order-card">
        <div class="card-main">
          <div>
            <div class="badge-row">
              <span class="badge ${badgeClass(order)}">${escapeHtml(order.statusLabel)}</span>
              <span class="badge">${order.priority === 'urgent' ? '加急' : order.priority === 'low' ? '低优先级' : '普通'}</span>
              <span class="badge">${escapeHtml(order.source)}</span>
            </div>
            <h3>${escapeHtml(order.orderNo)} · ${escapeHtml(order.device.brand)} ${escapeHtml(order.device.model)}</h3>
            <p class="meta">
              ${escapeHtml(order.customer.name)} ${escapeHtml(order.customer.phone)}<br>
              ${escapeHtml(order.device.category)} · ${escapeHtml(order.device.appearance)} · 序列号 ${escapeHtml(order.device.serialNo || '未填')}
            </p>
          </div>
          <div class="quote-row">
            <span class="quote-chip">报价<strong>${money.format(quote?.priceTotal || 0)}</strong></span>
            <span class="quote-chip">成本<strong>${money.format(quote?.costTotal || 0)}</strong></span>
            <span class="quote-chip">毛利<strong>${money.format(order.grossProfit || 0)}</strong></span>
          </div>
        </div>

        <div class="info-row">
          <span class="info-chip">诊断：${escapeHtml(order.diagnosis?.result || '未诊断')}</span>
          <span class="info-chip">翻新：${order.refurbishments.length} 条记录</span>
          <span class="info-chip">${qcText}</span>
        </div>

        <div class="timeline">
          <p><strong>问题：</strong>${escapeHtml(order.diagnosis?.fault || '等待技师诊断')}</p>
          <p><strong>翻新记录：</strong>${refurbishText}</p>
          <p><strong>更新：</strong>${formatTime(order.updatedAt)}</p>
        </div>

        <div class="card-actions">
          <button class="secondary-btn" data-action="diagnosis" data-id="${order.id}" ${order.status === 'cancelled' || order.status === 'delivered' ? 'disabled' : ''}>诊断</button>
          <button class="secondary-btn" data-action="quote" data-id="${order.id}" ${!order.canQuote ? 'disabled' : ''}>报价</button>
          <button class="primary-btn" data-action="approve" data-id="${order.id}" ${!order.canApprove ? 'disabled' : ''}>确认报价</button>
          <button class="secondary-btn" data-action="refurbishment" data-id="${order.id}" ${!order.canRefurbish ? 'disabled' : ''}>翻新记录</button>
          <button class="secondary-btn" data-action="quality-check" data-id="${order.id}" ${!order.canQualityCheck ? 'disabled' : ''}>质检</button>
          <button class="primary-btn" data-action="deliver" data-id="${order.id}" ${!order.canDeliver ? 'disabled' : ''}>交付</button>
          <button class="danger-btn" data-action="cancel" data-id="${order.id}" ${order.status === 'delivered' || order.status === 'cancelled' ? 'disabled' : ''}>取消</button>
          ${shouldShowPrintBtn(order) ? `<button class="secondary-btn print-btn" data-action="print" data-id="${order.id}">打印工单</button>` : ''}
        </div>
      </article>
    `;
  }).join('');
}

function render() {
  if (!state.dashboard) return;
  renderStatusOptions();
  renderStats();
  renderOrders();
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function submitIntake(event) {
  event.preventDefault();
  els.formMessage.textContent = '';
  try {
    await request('/api/workorders', {
      method: 'POST',
      body: JSON.stringify(formValues(els.intakeForm))
    });
    els.formMessage.textContent = '工单已创建';
    await loadDashboard();
  } catch (error) {
    els.formMessage.textContent = error.message;
  }
}

function findOrder(id) {
  return state.dashboard.orders.find(order => order.id === id);
}

function openDialog(title, bodyHtml, submitText, onSubmit) {
  els.dialogTitle.textContent = title;
  els.dialogBody.innerHTML = bodyHtml;
  els.dialogSubmitBtn.textContent = submitText;
  state.pendingSubmit = onSubmit;
  els.actionDialog.showModal();
}

function diagnosisDialog(order) {
  openDialog(`诊断 ${order.orderNo}`, `
    <label class="full">故障描述<textarea name="fault" required>${escapeHtml(order.diagnosis?.fault || '')}</textarea></label>
    <label class="full">诊断结果<textarea name="result" required>${escapeHtml(order.diagnosis?.result || '')}</textarea></label>
    <label>技师<input name="technician" required value="${escapeHtml(order.diagnosis?.technician || '周岚')}" /></label>
  `, '保存诊断', async payload => {
    await request(`/api/workorders/${order.id}/diagnosis`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function quoteDialog(order) {
  const items = order.quote?.items?.length ? order.quote.items : [
    { name: '主要配件', cost: 120, price: 220 },
    { name: '清洁检测', cost: 30, price: 90 }
  ];
  openDialog(`报价 ${order.orderNo}`, `
    <div class="quote-lines">
      ${items.map(item => `
        <div class="quote-line">
          <input name="itemName" required value="${escapeHtml(item.name)}" placeholder="项目" />
          <input name="itemCost" type="number" min="0" required value="${item.cost}" placeholder="成本" />
          <input name="itemPrice" type="number" min="0" required value="${item.price}" placeholder="报价" />
        </div>
      `).join('')}
      <div class="quote-line">
        <input name="itemName" value="" placeholder="项目" />
        <input name="itemCost" type="number" min="0" value="" placeholder="成本" />
        <input name="itemPrice" type="number" min="0" value="" placeholder="报价" />
      </div>
    </div>
  `, '保存报价', async payload => {
    const form = els.actionForm;
    const names = new FormData(form).getAll('itemName');
    const costs = new FormData(form).getAll('itemCost');
    const prices = new FormData(form).getAll('itemPrice');
    const itemsPayload = names.map((name, index) => ({
      name,
      cost: Number(costs[index] || 0),
      price: Number(prices[index] || 0)
    })).filter(item => item.name && item.price > 0);
    await request(`/api/workorders/${order.id}/quote`, {
      method: 'POST',
      body: JSON.stringify({ items: itemsPayload })
    });
  });
}

function approveDialog(order) {
  openDialog(`确认报价 ${order.orderNo}`, `
    <p class="full">客户已确认报价 ${money.format(order.quote?.priceTotal || 0)}，确认后工单进入待翻新。</p>
  `, '确认', async () => {
    await request(`/api/workorders/${order.id}/approve`, { method: 'POST', body: '{}' });
  });
}

function refurbishmentDialog(order) {
  openDialog(`翻新记录 ${order.orderNo}`, `
    <label class="full">处理内容<textarea name="content" required>更换损耗件并完成整机清洁，功能复测正常。</textarea></label>
    <label>操作人<input name="operator" required value="陈一" /></label>
    <label>工时<input name="hours" type="number" min="0" step="0.5" value="1.5" /></label>
  `, '保存记录', async payload => {
    await request(`/api/workorders/${order.id}/refurbishment`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function qualityCheckDialog(order) {
  openDialog(`质检 ${order.orderNo}`, `
    <label>结果
      <select name="result">
        <option value="pass">通过</option>
        <option value="fail">退回翻新</option>
      </select>
    </label>
    <label>质检人<input name="inspector" required value="秦望" /></label>
    <label class="full">备注<textarea name="notes">外观、开机、充电、联网、核心功能测试通过。</textarea></label>
  `, '保存质检', async payload => {
    await request(`/api/workorders/${order.id}/quality-check`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function deliverDialog(order) {
  openDialog(`交付 ${order.orderNo}`, `
    <label>接收人<input name="receiver" required value="${escapeHtml(order.customer.name)}" /></label>
    <label>交付方式
      <select name="method">
        <option>门店自提</option>
        <option>顺丰寄送</option>
        <option>批量出库</option>
      </select>
    </label>
    <label class="full">备注<textarea name="notes">已告知质保范围和设备检测结果。</textarea></label>
  `, '确认交付', async payload => {
    await request(`/api/workorders/${order.id}/deliver`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function cancelDialog(order) {
  openDialog(`取消 ${order.orderNo}`, `
    <label class="full">取消原因<textarea name="reason" required>客户取消翻新。</textarea></label>
  `, '确认取消', async payload => {
    await request(`/api/workorders/${order.id}/cancel`, { method: 'POST', body: JSON.stringify(payload) });
  });
}

function buildPrintView(order) {
  const device = order.device;
  const diagnosis = order.diagnosis;
  const quote = order.quote;
  const refurbishments = order.refurbishments || [];
  const qualityCheck = order.qualityCheck;
  const delivery = order.delivery;

  const quoteItemsHtml = quote?.items?.length
    ? quote.items.map(item => `
        <tr>
          <td>${escapeHtml(item.name)}</td>
          <td class="num">${money.format(item.cost)}</td>
          <td class="num">${money.format(item.price)}</td>
        </tr>
      `).join('')
    : '<tr><td colspan="3">暂无报价明细</td></tr>';

  const refurbishHtml = refurbishments.length
    ? refurbishments.map((item, idx) => `
        <div class="refurbish-item">
          <div class="refurbish-head">
            <span class="refurbish-idx">第 ${idx + 1} 条</span>
            <span class="refurbish-operator">操作人：${escapeHtml(item.operator)}</span>
            <span class="refurbish-hours">工时：${item.hours} 小时</span>
          </div>
          <div class="refurbish-content">${escapeHtml(item.content)}</div>
          <div class="refurbish-time">时间：${formatTime(item.createdAt)}</div>
        </div>
      `).join('')
    : '<p class="muted">暂无翻新记录</p>';

  return `
    <div class="print-document">
      <div class="print-header">
        <div class="print-title">
          <h1>设备翻新工单</h1>
          <p class="print-subtitle">Refurbish Work Order</p>
        </div>
        <div class="print-meta">
          <p><strong>工单编号：</strong>${escapeHtml(order.orderNo)}</p>
          <p><strong>工单状态：</strong>${escapeHtml(order.statusLabel)}</p>
          <p><strong>优先级：</strong>${order.priority === 'urgent' ? '加急' : order.priority === 'low' ? '低' : '普通'}</p>
          <p><strong>来源：</strong>${escapeHtml(order.source)}</p>
          <p><strong>创建时间：</strong>${formatTime(order.createdAt)}</p>
        </div>
      </div>

      <section class="print-section">
        <h2>客户信息</h2>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">客户姓名</span>
            <span class="info-value">${escapeHtml(order.customer.name)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">联系电话</span>
            <span class="info-value">${escapeHtml(order.customer.phone)}</span>
          </div>
        </div>
      </section>

      <section class="print-section">
        <h2>设备信息</h2>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">设备类型</span>
            <span class="info-value">${escapeHtml(device.category)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">品牌</span>
            <span class="info-value">${escapeHtml(device.brand)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">型号</span>
            <span class="info-value">${escapeHtml(device.model)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">序列号</span>
            <span class="info-value">${escapeHtml(device.serialNo || '未填')}</span>
          </div>
          <div class="info-item">
            <span class="info-label">外观等级</span>
            <span class="info-value">${escapeHtml(device.appearance)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">随机附件</span>
            <span class="info-value">${escapeHtml(device.accessories || '无')}</span>
          </div>
        </div>
      </section>

      <section class="print-section">
        <h2>诊断结论</h2>
        ${diagnosis ? `
          <div class="diagnosis-block">
            <p><strong>故障描述：</strong></p>
            <p class="diagnosis-text">${escapeHtml(diagnosis.fault)}</p>
            <p><strong>诊断结果：</strong></p>
            <p class="diagnosis-text">${escapeHtml(diagnosis.result)}</p>
            <p class="diagnosis-meta">
              <span>技师：${escapeHtml(diagnosis.technician)}</span>
              <span>诊断时间：${formatTime(diagnosis.checkedAt)}</span>
            </p>
          </div>
        ` : '<p class="muted">尚未进行诊断</p>'}
      </section>

      <section class="print-section">
        <h2>报价明细</h2>
        ${quote ? `
          <table class="quote-table">
            <thead>
              <tr>
                <th>项目</th>
                <th class="num">成本</th>
                <th class="num">报价</th>
              </tr>
            </thead>
            <tbody>
              ${quoteItemsHtml}
            </tbody>
            <tfoot>
              <tr>
                <th>合计</th>
                <th class="num">${money.format(quote.costTotal || 0)}</th>
                <th class="num">${money.format(quote.priceTotal || 0)}</th>
              </tr>
              <tr>
                <th colspan="2">毛利</th>
                <th class="num">${money.format(order.grossProfit || 0)}</th>
              </tr>
            </tfoot>
          </table>
          ${quote.confirmed ? `<p class="quote-status">报价已确认 · 确认时间：${formatTime(quote.confirmedAt)}</p>` : '<p class="quote-status">报价待确认</p>'}
        ` : '<p class="muted">暂无报价</p>'}
      </section>

      <section class="print-section">
        <h2>翻新内容</h2>
        <div class="refurbish-list">
          ${refurbishHtml}
        </div>
      </section>

      ${qualityCheck ? `
      <section class="print-section">
        <h2>质检记录</h2>
        <div class="qc-block">
          <p><strong>质检结果：</strong><span class="qc-result ${qualityCheck.result === 'pass' ? 'pass' : 'fail'}">${qualityCheck.result === 'pass' ? '通过' : '退回'}</span></p>
          <p><strong>质检人：</strong>${escapeHtml(qualityCheck.inspector)}</p>
          <p><strong>备注：</strong>${escapeHtml(qualityCheck.notes || '无')}</p>
          <p><strong>质检时间：</strong>${formatTime(qualityCheck.checkedAt)}</p>
        </div>
      </section>
      ` : ''}

      <section class="print-section">
        <h2>交付记录</h2>
        ${delivery ? `
        <div class="delivery-block">
          <p><strong>接收人：</strong>${escapeHtml(delivery.receiver)}</p>
          <p><strong>交付方式：</strong>${escapeHtml(delivery.method)}</p>
          <p><strong>备注：</strong>${escapeHtml(delivery.notes || '无')}</p>
          <p><strong>交付时间：</strong>${formatTime(delivery.deliveredAt)}</p>
        </div>
        ` : `
        <div class="delivery-empty">
          <p><span class="delivery-status">尚未交付</span></p>
          <p class="muted">当前工单状态：${escapeHtml(order.statusLabel)}。待质检通过完成交付后，此处将显示交付详情。</p>
        </div>
        `}
      </section>

      <div class="print-footer">
        <p>本单据为系统自动生成，作为客户取件凭证</p>
        <p>打印时间：${formatTime(new Date().toISOString())}</p>
      </div>
    </div>
  `;
}

function openPrintDialog(order) {
  els.printDialogTitle.textContent = `打印工单 ${order.orderNo}`;
  els.printContent.innerHTML = buildPrintView(order);
  els.printDialog.showModal();
}

function handlePrint() {
  window.print();
}

function handleOrderAction(event) {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const order = findOrder(button.dataset.id);
  if (!order) return;

  const dialogs = {
    diagnosis: diagnosisDialog,
    quote: quoteDialog,
    approve: approveDialog,
    refurbishment: refurbishmentDialog,
    'quality-check': qualityCheckDialog,
    deliver: deliverDialog,
    cancel: cancelDialog,
    print: openPrintDialog
  };
  dialogs[button.dataset.action]?.(order);
}

async function submitAction(event) {
  event.preventDefault();
  if (!state.pendingSubmit) return;
  const payload = formValues(els.actionForm);
  els.dialogSubmitBtn.disabled = true;
  try {
    await state.pendingSubmit(payload);
    els.actionDialog.close();
    await loadDashboard();
  } catch (error) {
    alert(error.message);
  } finally {
    els.dialogSubmitBtn.disabled = false;
  }
}

els.refreshBtn.addEventListener('click', loadDashboard);
els.statusFilter.addEventListener('change', event => {
  state.statusFilter = event.target.value;
  renderOrders();
});
els.roleSwitch.addEventListener('change', event => {
  state.currentRole = event.target.value;
  renderOrders();
});
els.intakeForm.addEventListener('submit', submitIntake);
els.orderList.addEventListener('click', handleOrderAction);
els.actionForm.addEventListener('submit', submitAction);
els.closeDialogBtn.addEventListener('click', () => els.actionDialog.close());
els.dialogCancelBtn.addEventListener('click', () => els.actionDialog.close());
els.closePrintBtn.addEventListener('click', () => els.printDialog.close());
els.printBtn.addEventListener('click', handlePrint);

loadDashboard().catch(error => {
  els.orderList.innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
});
