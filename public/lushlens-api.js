/* Add <script src="lushlens-api.js"></script> just before </body> in index.html (after the main script). */
(function () {
  // Designs and prices come from MongoDB
  fetch('/api/products').then(r => r.json()).then(list => {
    products.length = 0;
    list.forEach(p => products.push({ id: p.code, category: p.category, name: p.name, price: p.price, image: p.image ? encodeURI(p.image) : '' }));
    renderCart();
    if (document.getElementById('categoryPage').classList.contains('active')) renderProducts();
  }).catch(() => notify('Could not load designs. Please refresh.'));

  const links = document.querySelector('.nav-links');
  if (links && !links.querySelector('a[href="/scan.html"]')) {
    links.insertAdjacentHTML('beforeend', '<li><a href="/scan.html">Try on</a></li><li><a href="/track.html">Track order</a></li>');
  }

  // Small round logo in the centre of the footer -> admin login
  const fi = document.querySelector('.footer-inner');
  if (fi && !document.getElementById('adminDot')) {
    const a = document.createElement('a');
    a.id = 'adminDot'; a.href = '/admin.html'; a.title = 'Team login'; a.setAttribute('aria-label', 'Team login');
    a.style.cssText = 'display:flex;width:38px;height:38px;margin:20px auto 0;border-radius:50%;border:1px solid #ffffff66;overflow:hidden;align-items:center;justify-content:center;color:#f5eae8;font:italic 15px Georgia,serif;text-decoration:none;opacity:.85';
    const img = new Image(); img.src = '/logo.png'; img.alt = ''; img.style.cssText = 'width:100%;height:100%;object-fit:cover';
    img.onerror = () => { img.remove(); a.textContent = 'LL'; };
    a.appendChild(img); fi.appendChild(a);
  }

  // Email box on the checkout form (optional, used for the confirmation email)
  const phoneField = document.getElementById('customerPhone');
  if (phoneField && !document.getElementById('customerEmail')) {
    phoneField.closest('.form-field').insertAdjacentHTML('afterend',
      '<div class="form-field full-field"><label for="customerEmail">Email (for your order confirmation)</label><input id="customerEmail" name="email" type="email" autocomplete="email" placeholder="you@example.com"></div>');
  }

  const note = document.querySelector('.checkout-note');
  if (note) note.textContent = 'After ordering you will get an order reference. Use it with your phone number on the Track order page.';

  // Runs before the old "save on this device" handler and replaces it
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'checkoutForm') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!cart.length) return notify('Your bag is empty.');
    const f = new FormData(e.target), btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    const msg = document.getElementById('orderMessage');
    try {
      const res = await fetch('/api/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: { name: f.get('name'), phone: f.get('phone'), email: f.get('email'), address: f.get('address'), city: f.get('city'), notes: f.get('notes') },
          paymentMethod: f.get('payment'),
          items: cart.map(i => ({ id: i.id, quantity: i.quantity })),
          scanId: sessionStorage.getItem('lushLensScanId') || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order failed');
      const link = '/track.html?ref=' + encodeURIComponent(data.reference) + '&phone=' + encodeURIComponent(f.get('phone'));
      msg.innerHTML = `<strong>Order placed · ${escapeHTML(data.reference)}</strong><br>Total Rs ${data.total.toLocaleString('en-PK')}. Please save this reference. To track your order you need the reference and the phone number you just entered (${escapeHTML(f.get('phone'))}). <a href="${link}">Track this order</a>.`;
      msg.classList.add('show');
      cart = []; saveState(); e.target.reset();
    } catch (err) { notify(err.message); }
    btn.disabled = false;
  }, true);
})();
