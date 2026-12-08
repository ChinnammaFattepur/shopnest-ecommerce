import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Bell, Box, CalendarDays, ChartNoAxesCombined, Check, ChevronDown, CircleAlert, CircleCheck, CircleDollarSign, CircleX, ClipboardList, CreditCard, Edit, Eye, Grid2X2, ImagePlus, Info, Layers, LayoutDashboard, LogOut, Menu, Package, Plus, PlusCircle, RefreshCw, Search, Settings, ShoppingCart, SlidersHorizontal, Tags, Trash2, TrendingUp, Upload, Users, X } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'react-toastify';
import api from './services/api';
import './admin-payments.css';

const green = ['#329b37', '#70c934', '#a8dc73', '#c9e8a8', '#e1f1d2', '#8cbf77', '#5ea854'];
const money = value => `₹${Number(value || 0).toLocaleString('en-IN')}`;
const statusOptions = ['Pending', 'Processing', 'Confirmed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
const presetSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const brandOptions = ['ShopNest', 'ShopNest Essentials', 'UrbanCraft', 'PureLiving', 'FitCore', 'TechNova', 'Other'];

function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxSide = 900;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        if (scale === 1 && result.length < 180000) {
          resolve(result);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

function ProductModal({ editing, categories, onClose, onSaved }) {
  const isEdit = Boolean(editing?._id);
  const fileInputRef = useRef(null);
  const [form, setForm] = useState(() => {
    const hasCompareAt = editing?._id && editing?.oldPrice != null && editing.oldPrice !== '' && editing?.price != null && Number(editing.price) < Number(editing.oldPrice);
    const initialRegular = editing?._id
      ? (editing?.oldPrice != null && editing.oldPrice !== '' ? String(editing.oldPrice) : (editing?.price != null ? String(editing.price) : ''))
      : '';
    const initialSale = hasCompareAt ? String(editing.price) : '';
    const initialDiscount = hasCompareAt && Number(initialRegular) > 0
      ? String(Math.round(((Number(initialRegular) - Number(initialSale)) / Number(initialRegular)) * 100))
      : '';
    return {
      name: editing?.name || '',
      sku: editing?.sku || editing?.slug || '',
      category: editing?.category?._id || editing?.category || '',
      brand: editing?.brand || '',
      description: editing?.description || '',
      regularPrice: initialRegular,
      salePrice: initialSale,
      discount: initialDiscount,
      costPrice: editing?.costPrice ?? '',
      stock: editing?.stock ?? 0,
      isActive: String(editing?.isActive !== false),
      sizes: Array.isArray(editing?.sizes) ? editing.sizes.join(', ') : '',
      colors: Array.isArray(editing?.colors) ? editing.colors.join(', ') : '',
      featured: Boolean(editing?.featured),
      bestSeller: Boolean(editing?.bestSeller),
      isNew: Boolean(editing?.isNew)
    };
  });
  const [images, setImages] = useState(() => (Array.isArray(editing?.images) ? editing.images.filter(Boolean).slice(0, 5) : []));
  const [imageUrl, setImageUrl] = useState('');
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const onKeyDown = event => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onClose]);

  const updateField = (field, value) => {
    setForm(current => ({ ...current, [field]: value }));
    setErrors(current => (current[field] ? { ...current, [field]: '' } : current));
  };

  const handleRegularPriceChange = value => {
    setForm(current => {
      const next = { ...current, regularPrice: value };
      const reg = Number(value);
      if (value !== '' && !Number.isNaN(reg) && reg > 0) {
        if (current.salePrice !== '' && !Number.isNaN(Number(current.salePrice)) && Number(current.salePrice) <= reg) {
          next.discount = String(Math.round(((reg - Number(current.salePrice)) / reg) * 100));
        } else if (current.discount !== '' && Number(current.discount) > 0 && Number(current.discount) <= 99) {
          next.salePrice = String(Math.round(reg * (1 - Number(current.discount) / 100) * 100) / 100);
        }
      }
      return next;
    });
    setErrors(current => ({ ...current, regularPrice: '', salePrice: '', discount: '' }));
  };

  const handleSalePriceChange = value => {
    setForm(current => {
      const next = { ...current, salePrice: value };
      const reg = Number(current.regularPrice);
      const sale = Number(value);
      if (value === '') {
        next.discount = '';
      } else if (current.regularPrice !== '' && !Number.isNaN(reg) && reg > 0 && !Number.isNaN(sale) && sale >= 0 && sale <= reg) {
        next.discount = String(Math.round(((reg - sale) / reg) * 100));
      }
      return next;
    });
    setErrors(current => ({ ...current, salePrice: '', discount: '' }));
  };

  const handleDiscountChange = value => {
    setForm(current => {
      const next = { ...current, discount: value };
      const reg = Number(current.regularPrice);
      const disc = Number(value);
      if (value === '') {
        next.salePrice = '';
      } else if (current.regularPrice !== '' && !Number.isNaN(reg) && reg > 0 && !Number.isNaN(disc) && disc >= 0 && disc <= 99) {
        next.salePrice = disc > 0 ? String(Math.round(reg * (1 - disc / 100) * 100) / 100) : '';
      }
      return next;
    });
    setErrors(current => ({ ...current, salePrice: '', discount: '' }));
  };

  const handleFiles = async fileList => {
    const picked = Array.from(fileList || []).filter(file => file.type.startsWith('image/'));
    if (!picked.length) {
      toast.error('Please select valid image files (JPG, PNG, WebP).');
      return;
    }
    const available = Math.max(0, 5 - images.length);
    if (!available) {
      toast.info('Maximum 5 product images allowed.');
      return;
    }
    try {
      const encoded = await Promise.all(picked.slice(0, available).map(readImageAsDataUrl));
      setImages(current => [...current, ...encoded].slice(0, 5));
      setErrors(current => ({ ...current, images: '' }));
      if (picked.length > available) toast.info('Only the first 5 images were kept.');
    } catch {
      toast.error('Could not process one or more selected images.');
    }
  };

  const addImageUrl = () => {
    const trimmed = imageUrl.trim();
    if (!trimmed) return;
    if (images.length >= 5) {
      toast.info('Maximum 5 product images allowed.');
      return;
    }
    setImages(current => (current.includes(trimmed) ? current : [...current, trimmed].slice(0, 5)));
    setImageUrl('');
    setErrors(current => ({ ...current, images: '' }));
  };

  const toggleSize = size => {
    const list = form.sizes.split(',').map(s => s.trim()).filter(Boolean);
    const exists = list.includes(size);
    const next = exists ? list.filter(s => s !== size) : [...list, size];
    updateField('sizes', next.join(', '));
  };

  const selectedSizes = form.sizes.split(',').map(s => s.trim()).filter(Boolean);
  const stockNum = Number(form.stock === '' ? 0 : form.stock);
  const stockMeta = stockNum <= 0
    ? { label: 'Out of Stock', tone: 'out' }
    : stockNum <= 5
      ? { label: 'Low Stock', tone: 'low' }
      : { label: 'In Stock', tone: 'in' };

  const availableBrands = useMemo(() => (
    form.brand && !brandOptions.includes(form.brand) ? [form.brand, ...brandOptions] : brandOptions
  ), [form.brand]);

  const submit = async event => {
    event.preventDefault();
    if (saving) return;

    const pendingUrl = imageUrl.trim();
    const finalImages = pendingUrl && images.length < 5 && !images.includes(pendingUrl)
      ? [...images, pendingUrl]
      : images;

    const regNum = Number(form.regularPrice);
    const saleNum = Number(form.salePrice);
    const discNum = Number(form.discount);
    const costNum = Number(form.costPrice);

    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Product name is required.';
    if (!isEdit && !form.sku.trim()) nextErrors.sku = 'Product code (SKU) is required.';
    else if (form.sku.trim() && !/^[A-Za-z0-9_-]{2,40}$/.test(form.sku.trim())) nextErrors.sku = 'Use 2–40 letters, numbers, hyphens, or underscores.';
    if (!form.category) nextErrors.category = 'Please select a category.';
    if (form.regularPrice === '' || Number.isNaN(regNum) || regNum < 0) nextErrors.regularPrice = 'Enter a valid regular price (0 or higher).';
    if (form.salePrice !== '' && (Number.isNaN(saleNum) || saleNum < 0)) nextErrors.salePrice = 'Enter a valid sale price.';
    else if (form.salePrice !== '' && form.regularPrice !== '' && saleNum > regNum) nextErrors.salePrice = 'Sale price cannot exceed regular price.';
    if (form.discount !== '' && (Number.isNaN(discNum) || discNum < 0 || discNum > 99)) nextErrors.discount = 'Enter a discount between 0 and 99%.';
    if (form.costPrice !== '' && (Number.isNaN(costNum) || costNum < 0)) nextErrors.costPrice = 'Enter a valid cost price.';
    if (form.stock === '' || Number.isNaN(stockNum) || stockNum < 0) nextErrors.stock = 'Enter a valid stock quantity (0 or higher).';
    if (!finalImages.length) nextErrors.images = 'Please add at least one product image.';

    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    const hasSale = form.salePrice !== '' && saleNum < regNum;
    const payload = {
      name: form.name.trim(),
      category: form.category,
      description: form.description.trim(),
      price: hasSale ? saleNum : regNum,
      stock: stockNum,
      images: finalImages,
      isActive: form.isActive === 'true',
      sizes: selectedSizes,
      colors: form.colors.split(',').map(c => c.trim()).filter(Boolean),
      featured: form.featured,
      bestSeller: form.bestSeller,
      isNew: form.isNew
    };
    if (form.sku.trim()) payload.sku = form.sku.trim();
    if (form.brand) payload.brand = form.brand;
    if (hasSale) payload.oldPrice = regNum;
    else if (isEdit) payload.oldPrice = null;
    if (form.costPrice !== '') payload.costPrice = costNum;

    setSaving(true);
    try {
      if (isEdit) await api.put(`/products/${editing._id}`, payload);
      else await api.post('/products', payload);
      toast.success(isEdit ? 'Product updated' : 'Product added');
      onSaved();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  return <div className="sn-admin-modal-backdrop sn-product-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && !saving && onClose()}>
    <form className="sn-product-modal" onSubmit={submit} noValidate role="dialog" aria-modal="true" aria-labelledby="sn-product-modal-title">
      <header className="sn-product-modal-header">
        <div className="sn-product-modal-title-wrap">
          <span className="sn-product-modal-icon" aria-hidden="true"><Package size={20} /></span>
          <div>
            <h2 id="sn-product-modal-title">{isEdit ? 'Edit Product' : 'Add New Product'}</h2>
            <p>{isEdit ? 'Update product information in your ShopNest store.' : 'Add product information to your ShopNest store.'}</p>
          </div>
        </div>
        <button type="button" className="sn-product-modal-close" aria-label="Close" disabled={saving} onClick={onClose}><X size={18} /></button>
      </header>

      <div className="sn-product-modal-body">
        <div className="sn-product-col">
          <section className="sn-product-section">
            <div className="sn-product-section-head"><Info size={16} /><span>Basic Information</span></div>
            <div className="sn-product-grid-2">
              <label className="sn-product-field">
                <span>Product Name <em>*</em></span>
                <input type="text" placeholder="Enter product name" value={form.name} disabled={saving} onChange={event => updateField('name', event.target.value)} className={errors.name ? 'has-error' : undefined} />
                {errors.name && <small className="sn-product-error">{errors.name}</small>}
              </label>
              <label className="sn-product-field">
                <span>SKU / Product Code <em>*</em></span>
                <input type="text" placeholder="e.g. SN1001" value={form.sku} disabled={saving} onChange={event => updateField('sku', event.target.value)} className={errors.sku ? 'has-error' : undefined} />
                {errors.sku && <small className="sn-product-error">{errors.sku}</small>}
              </label>
            </div>
            <div className="sn-product-grid-2">
              <label className="sn-product-field">
                <span>Category <em>*</em></span>
                <select value={form.category} disabled={saving} onChange={event => updateField('category', event.target.value)} className={errors.category ? 'has-error' : undefined}>
                  <option value="">Select category</option>
                  {categories.map(category => <option key={category._id} value={category._id}>{category.name}</option>)}
                </select>
                {errors.category && <small className="sn-product-error">{errors.category}</small>}
              </label>
              <label className="sn-product-field">
                <span>Brand</span>
                <select value={form.brand} disabled={saving} onChange={event => updateField('brand', event.target.value)}>
                  <option value="">Select brand</option>
                  {availableBrands.map(brand => <option key={brand} value={brand}>{brand}</option>)}
                </select>
              </label>
            </div>
            <label className="sn-product-field">
              <span>Product Description</span>
              <div className="sn-product-textarea-wrap">
                <textarea rows={4} placeholder="Enter product description..." value={form.description} disabled={saving} onChange={event => updateField('description', event.target.value)} />
                <span className="sn-product-char-count">{form.description.length} / 500</span>
              </div>
            </label>
          </section>

          <section className="sn-product-section">
            <div className="sn-product-section-head"><Tags size={16} /><span>Pricing Information</span></div>
            <div className="sn-product-grid-2">
              <label className="sn-product-field">
                <span>Regular Price <em>*</em></span>
                <div className={`sn-product-affix${errors.regularPrice ? ' has-error' : ''}`}>
                  <span>₹</span>
                  <input type="number" min="0" step="any" placeholder="0.00" value={form.regularPrice} disabled={saving} onChange={event => handleRegularPriceChange(event.target.value)} />
                </div>
                {errors.regularPrice && <small className="sn-product-error">{errors.regularPrice}</small>}
              </label>
              <label className="sn-product-field">
                <span>Sale Price</span>
                <div className={`sn-product-affix${errors.salePrice ? ' has-error' : ''}`}>
                  <span>₹</span>
                  <input type="number" min="0" step="any" placeholder="0.00" value={form.salePrice} disabled={saving} onChange={event => handleSalePriceChange(event.target.value)} />
                </div>
                {errors.salePrice && <small className="sn-product-error">{errors.salePrice}</small>}
              </label>
              <label className="sn-product-field">
                <span>Discount (%)</span>
                <div className={`sn-product-affix${errors.discount ? ' has-error' : ''}`}>
                  <span>%</span>
                  <input type="number" min="0" max="99" step="1" placeholder="0" value={form.discount} disabled={saving} onChange={event => handleDiscountChange(event.target.value)} />
                </div>
                {errors.discount && <small className="sn-product-error">{errors.discount}</small>}
              </label>
              <label className="sn-product-field">
                <span>Cost Price</span>
                <div className={`sn-product-affix${errors.costPrice ? ' has-error' : ''}`}>
                  <span>₹</span>
                  <input type="number" min="0" step="any" placeholder="0.00" value={form.costPrice} disabled={saving} onChange={event => updateField('costPrice', event.target.value)} />
                </div>
                {errors.costPrice && <small className="sn-product-error">{errors.costPrice}</small>}
              </label>
            </div>
          </section>
        </div>

        <div className="sn-product-col">
          <section className="sn-product-section">
            <div className="sn-product-section-head"><ImagePlus size={16} /><span>Product Images</span></div>
            <div
              className={`sn-product-dropzone${dragging ? ' is-dragging' : ''}${errors.images ? ' has-error' : ''}`}
              onDragOver={event => { event.preventDefault(); if (!saving) setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={event => { event.preventDefault(); setDragging(false); if (!saving) handleFiles(event.dataTransfer.files); }}
            >
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden disabled={saving} onChange={event => { handleFiles(event.target.files); event.target.value = ''; }} />
              <span className="sn-product-drop-icon" aria-hidden="true"><Upload size={22} /></span>
              <b>Drag &amp; drop product images here</b>
              <small>or click to browse from your device</small>
              <button type="button" className="sn-product-browse-btn" disabled={saving || images.length >= 5} onClick={() => fileInputRef.current?.click()}>
                <ImagePlus size={15} /><span>Choose Images</span>
              </button>
              <span className="sn-product-drop-hint">Upload up to 5 images (JPG, PNG, WebP)</span>
            </div>

            <div className="sn-product-url-row">
              <input
                type="text"
                placeholder="Or paste image URL (https://… or /product.jpg)"
                value={imageUrl}
                disabled={saving || images.length >= 5}
                onChange={event => setImageUrl(event.target.value)}
                onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addImageUrl(); } }}
              />
              <button type="button" className="sn-product-url-btn" disabled={saving || !imageUrl.trim() || images.length >= 5} onClick={addImageUrl}>Add URL</button>
            </div>
            {errors.images && <small className="sn-product-error">{errors.images}</small>}

            {images.length > 0 && <div className="sn-product-previews">
              {images.map((src, index) => <div className="sn-product-thumb" key={`${src.slice(0, 32)}-${index}`}>
                <img src={src} alt={`Product preview ${index + 1}`} />
                {index === 0 && <span className="sn-product-thumb-main">Main</span>}
                <button type="button" className="sn-product-thumb-remove" aria-label={`Remove image ${index + 1}`} disabled={saving} onClick={() => setImages(current => current.filter((_, i) => i !== index))}><X size={12} /></button>
              </div>)}
              {images.length < 5 && <button type="button" className="sn-product-thumb-add" disabled={saving} onClick={() => fileInputRef.current?.click()}><Plus size={18} /><span>Add More</span></button>}
            </div>}
          </section>

          <section className="sn-product-section">
            <div className="sn-product-section-head"><Layers size={16} /><span>Inventory &amp; Availability</span></div>
            <div className="sn-product-inventory-grid">
              <label className="sn-product-field">
                <span>Stock Quantity <em>*</em></span>
                <input type="number" min="0" placeholder="0" value={form.stock} disabled={saving} onChange={event => updateField('stock', event.target.value)} className={errors.stock ? 'has-error' : undefined} />
                {errors.stock && <small className="sn-product-error">{errors.stock}</small>}
              </label>
              <div className="sn-product-field">
                <span>Stock Status</span>
                <div className={`sn-product-status-box ${stockMeta.tone}`}><i /><span>{stockMeta.label}</span></div>
              </div>
              <label className="sn-product-field">
                <span>Availability</span>
                <select value={form.isActive} disabled={saving} onChange={event => updateField('isActive', event.target.value)}>
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </label>
            </div>
          </section>

          <section className="sn-product-section">
            <div className="sn-product-section-head"><SlidersHorizontal size={16} /><span>Product Variations</span></div>
            <div className="sn-product-grid-2">
              <label className="sn-product-field">
                <span>Size <small>(Optional)</small></span>
                <input type="text" placeholder="e.g. S, M, L, XL" value={form.sizes} disabled={saving} onChange={event => updateField('sizes', event.target.value)} />
              </label>
              <label className="sn-product-field">
                <span>Color <small>(Optional)</small></span>
                <input type="text" placeholder="e.g. #252525, Olive" value={form.colors} disabled={saving} onChange={event => updateField('colors', event.target.value)} />
              </label>
            </div>
            <div className="sn-product-size-pills" aria-label="Quick size presets">
              {presetSizes.map(size => <button type="button" key={size} disabled={saving} className={selectedSizes.includes(size) ? 'is-selected' : undefined} onClick={() => toggleSize(size)}>{size}</button>)}
            </div>
            <div className="sn-product-flags">
              {[['featured', 'Featured'], ['bestSeller', 'Best Seller'], ['isNew', 'New Arrival']].map(([key, label]) => <label key={key} className="sn-product-flag">
                <input type="checkbox" checked={form[key]} disabled={saving} onChange={event => updateField(key, event.target.checked)} />
                <span className="sn-product-flag-box">{form[key] && <Check size={12} />}</span>
                <span>{label}</span>
              </label>)}
            </div>
          </section>
        </div>
      </div>

      <footer className="sn-product-modal-footer">
        <button type="button" className="sn-product-btn-cancel" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="sn-product-btn-save" disabled={saving}>
          <PlusCircle size={16} />
          <span>{saving ? 'Saving Product…' : 'Save Product'}</span>
        </button>
      </footer>
    </form>
  </div>;
}

export function AdminLayout({ adminUser }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [drawer, setDrawer] = useState(false);
  const [productsOpen, setProductsOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const links = [
    ['Dashboard', '/admin/dashboard', LayoutDashboard], ['Orders', '/admin/orders', ShoppingCart],
    ['Products', '/admin/products', Package], ['Categories', '/admin/categories', Grid2X2],
    ['Customers', '/admin/customers', Users], ['Calendar', '/admin/calendar', CalendarDays], ['Payments', '/admin/payments', CreditCard], ['Returns & Refunds', '/admin/returns', RefreshCw], ['Sales & Reports', '/admin/reports', ChartNoAxesCombined],
    ['Settings', '/admin/settings', Settings]
  ];
  const logout = () => { localStorage.removeItem('sn-token'); localStorage.removeItem('sn-user'); localStorage.removeItem('sn-cart'); localStorage.removeItem('sn-wish'); localStorage.removeItem('sn-cart-owner'); window.dispatchEvent(new CustomEvent('sn-unauthorized')); navigate('/admin/login', { replace: true }); };
  return <div className="sn-admin-shell">
    {drawer && <button className="sn-admin-scrim" aria-label="Close navigation" onClick={() => setDrawer(false)} />}
    <aside className={`sn-admin-sidebar${drawer ? ' is-open' : ''}`}>
      <Link className="sn-admin-brand" to="/admin/dashboard"><span className="sn-admin-logo"><ShoppingCart size={23} /></span><span><b>ShopNest</b><small>Admin Panel</small></span></Link>
      <nav className="sn-admin-nav" aria-label="Admin navigation">
        {links.map(([label, href, Icon]) => {
          const active = label === 'Products'
            ? location.pathname.startsWith('/admin/products') || location.pathname.startsWith('/admin/inventory')
            : href === '/admin/dashboard'
              ? location.pathname === '/admin/dashboard' || location.pathname === '/admin' || location.pathname === '/admin/'
              : location.pathname === href || location.pathname === `${href}/`;
          return label === 'Products' ? <div className="sn-admin-nav-group" key={label}>
            <button type="button" className={`sn-admin-nav-link${active ? ' active' : ''}`} onClick={() => setProductsOpen(value => !value)}><span className="sn-admin-nav-icon"><Icon /></span><span>{label}</span><ChevronDown className={`sn-admin-nav-chevron${productsOpen ? ' rotated' : ''}`} /></button>
            {productsOpen && <div className="sn-admin-subnav"><Link to={href} onClick={() => setDrawer(false)}>All Products</Link><Link to={`${href}?new=1`} onClick={() => setDrawer(false)}>Add Product</Link><Link to={`${href}?stock=low`} onClick={() => setDrawer(false)}>Inventory</Link></div>}
          </div> : <Link key={label} className={`sn-admin-nav-link${active ? ' active' : ''}`} to={href} onClick={() => setDrawer(false)}><span className="sn-admin-nav-icon"><Icon /></span><span>{label}</span></Link>;
        })}
      </nav>
      <div className="sn-admin-sidebar-wave" aria-hidden="true"><svg viewBox="0 0 268 96" preserveAspectRatio="none"><path d="M0 78 C68 42, 134 92, 268 22 L268 96 L0 96 Z" fill="#dfeed9" opacity="0.55" /><path d="M0 88 C92 64, 174 54, 268 42 L268 96 L0 96 Z" fill="#d6ebd0" opacity="0.45" /></svg></div>
      <button type="button" className="sn-admin-logout" onClick={logout}><span className="sn-admin-nav-icon"><LogOut /></span><span>Log out</span></button>
    </aside>
    <section className="sn-admin-main">
      <header className="sn-admin-topbar"><button className="sn-admin-menu" aria-label="Open navigation" onClick={() => setDrawer(true)}><Menu /></button><label className="sn-admin-search"><Search /><input placeholder="Search for products, orders, customers…" onKeyDown={event => { if (event.key === 'Enter' && event.currentTarget.value.trim()) navigate(`/admin/products?q=${encodeURIComponent(event.currentTarget.value.trim())}`); }} /></label><div className="sn-admin-top-actions"><button className="sn-admin-bell" aria-label="Notifications"><Bell /><i /></button><button className="sn-admin-profile" onClick={() => setProfileOpen(open => !open)}><span className="sn-admin-avatar">{String(adminUser.name || 'A').slice(0, 2).toUpperCase()}</span><span><b>{adminUser.name}</b><small>Administrator</small></span><ChevronDown /></button>{profileOpen && <div className="sn-admin-profile-menu"><Link to="/admin/settings" onClick={() => setProfileOpen(false)}>Account settings</Link><button onClick={logout}>Log out</button></div>}</div></header>
      <main className="sn-admin-content" key={location.pathname}><Outlet /></main>
    </section>
  </div>;
}

export function Dashboard() {
  const [period, setPeriod] = useState('week');
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setError('');
    api.get('/admin/dashboard', { params: { period } }).then(({ data: result }) => active && setData(result)).catch(e => active && setError(e.response?.data?.message || 'Could not load dashboard data.'));
    return () => { active = false; };
  }, [period, refresh]);
  const summary = data?.summary;
  const cards = [
    ['Total Sales', money(summary?.sales), summary?.salesChange, ShoppingCart],
    ['Total Orders', Number(summary?.orders || 0).toLocaleString('en-IN'), summary?.ordersChange, Box],
    ['Total Customers', Number(summary?.customers || 0).toLocaleString('en-IN'), null, Users],
    ['Total Products', Number(summary?.products || 0).toLocaleString('en-IN'), null, Package]
  ];
  const chartData = useMemo(() => (data?.salesTrend || []).map(row => ({ ...row, label: period === 'year' ? new Date(`${row._id}-01`).toLocaleDateString('en-IN', { month: 'short' }) : new Date(`${row._id}T00:00:00`).toLocaleDateString('en-IN', { weekday: period === 'week' ? 'short' : undefined, day: 'numeric', month: period === 'week' ? undefined : 'short' }) })), [data, period]);
  return <div className="sn-admin-dashboard">
    <div className="sn-admin-welcome"><div><p className="sn-admin-eyebrow">STORE OVERVIEW</p><h1>Welcome back, {data?.admin?.name || 'Admin'} <span aria-hidden="true">👋</span></h1><p>Here’s what’s happening with your store today.</p></div><div className="sn-admin-period"><span>Analytics period</span><select value={period} onChange={event => setPeriod(event.target.value)} aria-label="Analytics period"><option value="today">Today</option><option value="week">Week</option><option value="month">Month</option><option value="year">Year</option></select></div></div>
    {error && <div className="sn-admin-error" role="alert">{error}<button onClick={() => setRefresh(current => current + 1)}>Retry</button></div>}
    <div className="sn-admin-stat-grid">{cards.map(([label, value, change, Icon]) => <article className="sn-admin-stat-card" key={label}><span className="sn-admin-stat-icon"><Icon /></span><div><span className="sn-admin-stat-label">{label}</span><strong>{value ?? '—'}</strong>{change !== null && change !== undefined && <small className={change >= 0 ? 'positive' : 'negative'}>{change >= 0 ? '↑' : '↓'} {Math.abs(change)}% <span>from previous period</span></small>}</div><i className="sn-admin-stat-decoration" /></article>)}</div>
    {summary?.lowStock > 0 && <Link className="sn-admin-low-stock" to="/admin/products?stock=low"><CircleAlert /> {summary.lowStock} products have low stock <span>Review inventory →</span></Link>}
    <div className="sn-admin-analytics-grid">
      <section className="sn-admin-card sn-admin-sales-card"><div className="sn-admin-card-heading"><div><h2>Sales Analytics</h2><p>Paid order revenue for this period</p></div><ChartNoAxesCombined /></div><div className="sn-admin-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}><defs><linearGradient id="snSalesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#54bd42" stopOpacity={0.24} /><stop offset="95%" stopColor="#54bd42" stopOpacity={0.015} /></linearGradient></defs><CartesianGrid stroke="#edf1e9" vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#778176', fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} width={58} tick={{ fill: '#778176', fontSize: 10 }} tickFormatter={value => value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`} /><Tooltip formatter={value => [money(value), 'Sales']} labelStyle={{ color: '#253329' }} contentStyle={{ borderRadius: 10, border: '1px solid #e6ebe4', boxShadow: '0 8px 24px #26352614' }} /><Area type="monotone" dataKey="sales" stroke="#36a334" strokeWidth={3} fill="url(#snSalesFill)" activeDot={{ r: 5, fill: '#268a2d', stroke: '#fff', strokeWidth: 2 }} isAnimationActive /></AreaChart></ResponsiveContainer></div>{!chartData.length && <p className="sn-admin-chart-empty">No paid sales recorded for this period.</p>}</section>
      <section className="sn-admin-card sn-admin-category-card"><div className="sn-admin-card-heading"><div><h2>Sales by Category</h2><p>Based on items in paid orders</p></div><Tags /></div><div className="sn-admin-category-content"><div className="sn-admin-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data?.salesByCategory || []} dataKey="sales" nameKey="_id" innerRadius="61%" outerRadius="88%" paddingAngle={2} stroke="none">{(data?.salesByCategory || []).map((row, index) => <Cell key={row._id} fill={green[index % green.length]} />)}</Pie><Tooltip formatter={value => money(value)} /></PieChart></ResponsiveContainer><div><b>{money((data?.salesByCategory || []).reduce((sum, row) => sum + row.sales, 0))}</b><small>Total sales</small></div></div><div className="sn-admin-legend">{(data?.salesByCategory || []).slice(0, 6).map((row, index, rows) => { const total = rows.reduce((sum, item) => sum + item.sales, 0); return <div key={row._id}><i style={{ background: green[index % green.length] }} /><span>{row._id}</span><b>{total ? Math.round(row.sales / total * 100) : 0}%</b></div>; })}{!data?.salesByCategory?.length && <p>No category sales to display.</p>}</div></div></section>
    </div>
    <div className="sn-admin-lower-grid">
      <section className="sn-admin-card sn-admin-orders-card"><div className="sn-admin-card-heading"><h2>Recent Orders</h2><Link to="/admin/orders">View all →</Link></div><div className="sn-admin-table-scroll"><table className="sn-admin-table"><thead><tr><th>Order ID</th><th>Customer</th><th>Items</th><th>Amount</th><th>Payment</th><th>Status</th><th>Action</th></tr></thead><tbody>{(data?.recentOrders || []).map(order => <tr key={order._id}><td>#{order.orderId || order._id.slice(-7)}</td><td>{order.user?.name || order.shippingAddress?.name || 'Customer'}</td><td>{order.items?.reduce((sum, item) => sum + Number(item.quantity || 0), 0) || 0}</td><td>{money(order.total)}</td><td><span className={`sn-admin-pill ${String(order.paymentStatus || 'Pending').toLowerCase()}`}>{order.paymentStatus || 'Pending'}</span></td><td><span className={`sn-admin-pill ${String(order.status).toLowerCase()}`}>{order.status}</span></td><td><Link className="sn-admin-icon-button" aria-label="View order" to="/admin/orders"><Eye size={16} /></Link></td></tr>)}</tbody></table>{!data?.recentOrders?.length && <p className="sn-admin-empty">No orders have been placed yet.</p>}</div></section>
      <section className="sn-admin-card sn-admin-top-products"><div className="sn-admin-card-heading"><h2>Top-Selling Products</h2><Link to="/admin/products">View all →</Link></div>{(data?.topProducts || []).map(item => <div className="sn-admin-top-product" key={item._id}><img src={item.image || '/shopnest-logo.png'} alt="" /><span><b>{item.name || 'Product'}</b><small>{Number(item.unitsSold || 0).toLocaleString('en-IN')} sold</small></span><strong>{money(item.revenue ? item.revenue / Math.max(item.unitsSold, 1) : 0)}</strong></div>)}{!data?.topProducts?.length && <p className="sn-admin-empty">Product sales will appear here.</p>}</section>
      <section className="sn-admin-card sn-admin-quick-actions"><h2>Quick Actions</h2><div><Link to="/admin/products?new=1"><Plus /><span>Add Product</span></Link><Link to="/admin/categories?new=1"><Tags /><span>Add Category</span></Link><Link to="/admin/reports"><ChartNoAxesCombined /><span>View Reports</span></Link><Link to="/admin/products?stock=low"><CircleAlert /><span>Low Stock</span></Link></div></section>
    </div>
  </div>;
}

function CategoryModal({ editing, onClose, onSaved }) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);

  const chooseFile = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const extensions = /\.(jpe?g|png|webp)$/i;
    const mimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const validType = mimeTypes.includes(file.type) || (!file.type && extensions.test(file.name));
    if (!validType) {
      setSelectedFile(null); setPreview(''); setUploadError('Choose a JPG, JPEG, PNG, or WEBP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSelectedFile(null); setPreview(''); setUploadError('Image must be 5 MB or smaller.');
      return;
    }
    setProcessing(true); setUploadError('');
    try {
      const dataUrl = await readImageAsDataUrl(file);
      await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = resolve;
        image.onerror = () => reject(new Error('Unsupported or invalid image.'));
        image.src = dataUrl;
      });
      setSelectedFile(file); setPreview(dataUrl);
    } catch {
      setSelectedFile(null); setPreview(''); setUploadError('Could not read this image. Please try another file.');
    } finally {
      setProcessing(false);
    }
  };

  const removeFile = () => {
    setSelectedFile(null); setPreview(''); setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const submit = async event => {
    event.preventDefault();
    if (saving || processing) return;
    const form = new FormData(event.currentTarget);
    const values = {
      name: String(form.get('name') || '').trim(),
      description: String(form.get('description') || ''),
      // A selected upload takes priority; otherwise preserve the manual URL.
      image: selectedFile ? preview : String(form.get('image') || '').trim(),
      isActive: form.get('isActive') === 'true'
    };
    if (!values.name) return;
    setSaving(true);
    try {
      if (editing?._id) await api.put(`/categories/${editing._id}`, values);
      else await api.post('/categories', values);
      toast.success(editing?._id ? 'Category updated' : 'Category saved');
      onSaved();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not save category.');
    } finally {
      setSaving(false);
    }
  };

  return <div className="sn-admin-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && !saving && !processing && onClose()}>
    <form className="sn-admin-modal sn-category-modal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="sn-category-modal-title">
      <div><h2 id="sn-category-modal-title">{editing?._id ? 'Edit' : 'Add'} category</h2><button type="button" className="sn-admin-icon-button" aria-label="Close" disabled={saving || processing} onClick={onClose}><X /></button></div>
      <label>Category name<input name="name" required defaultValue={editing.name || ''} disabled={saving} /></label>
      <label>Description<input name="description" defaultValue={editing.description || ''} disabled={saving} /></label>
      <div className="sn-category-image-field">
        <span className="sn-category-image-label">Category Image</span>
        <input ref={fileInputRef} className="sn-category-file-input" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={chooseFile} disabled={saving || processing} aria-label="Choose category image" />
        {selectedFile ? <div className="sn-category-image-preview"><img src={preview} alt="Selected category preview" /><div className="sn-category-image-details"><b>{selectedFile.name}</b><small>{(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Upload selected</small></div><button type="button" className="sn-category-remove-image" onClick={removeFile} disabled={saving}>Remove Image</button></div> : <button type="button" className="sn-category-upload-area" onClick={() => fileInputRef.current?.click()} disabled={saving || processing}><span className="sn-category-upload-icon"><Upload size={18} /></span><span><b>{processing ? 'Preparing image…' : 'Browse Image'}</b><small>Choose an image from your device</small><small>Supported formats: JPG, JPEG, PNG, WEBP · Max 5 MB</small></span></button>}
        {selectedFile && <button type="button" className="sn-category-change-image" onClick={() => fileInputRef.current?.click()} disabled={saving || processing}>Choose another image</button>}
        {uploadError && <small className="sn-category-upload-error" role="alert">{uploadError}</small>}
      </div>
      <label>Image URL<input name="image" defaultValue={editing.image || ''} disabled={saving} /><small className="sn-category-image-hint">An uploaded image takes priority. Remove it to use this URL instead.</small></label>
      <label>Status<select name="isActive" defaultValue={String(editing.isActive !== false)} disabled={saving}><option value="true">Active</option><option value="false">Inactive</option></select></label>
      <button className="sn-admin-button" type="submit" disabled={saving || processing}>{saving ? 'Saving…' : 'Save changes'}</button>
    </form>
  </div>;
}

export function AdminTable({ type }) {
  const location = useLocation();
  const [rows, setRows] = useState([]);
  const [categories, setCategories] = useState([]);
  const [query, setQuery] = useState(new URLSearchParams(location.search).get('q') || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const routeModalHandled = useRef('');
  const inventory = type === 'Inventory';
  const endpoint = type === 'Orders' ? '/orders' : type === 'Customers' ? '/users' : type === 'Categories' ? '/admin/categories' : '/admin/products';
  const mutationEndpoint = type === 'Categories' ? '/categories' : '/products';
  const load = () => {
    setLoading(true); setError('');
    Promise.all([api.get(endpoint), type === 'Products' || inventory ? api.get('/categories') : Promise.resolve({ data: [] })]).then(([response, categoryResponse]) => {
      setRows(response.data || []); setCategories(categoryResponse.data || []);
    }).catch(e => setError(e.response?.data?.message || `Could not load ${type.toLowerCase()}.`)).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [endpoint]);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setQuery(params.get('q') || '');
    const addRoute = location.pathname.endsWith('/add') && ['Products', 'Categories'].includes(type);
    const editMatch = location.pathname.match(/\/products\/edit\/([^/]+)$/);
    if (!addRoute && !editMatch) routeModalHandled.current = '';
    if ((params.get('new') === '1' || addRoute) && ['Products', 'Categories'].includes(type)) {
      if (routeModalHandled.current !== location.pathname) {
        setEditing({});
        routeModalHandled.current = location.pathname;
      }
      return;
    }
    if (editMatch && rows.length && routeModalHandled.current !== location.pathname) {
      const row = rows.find(item => String(item._id) === editMatch[1]);
      if (row) {
        setEditing(row);
        routeModalHandled.current = location.pathname;
      }
    }
  }, [location.search, location.pathname, type, rows]);
  const filtered = useMemo(() => rows.filter(row => {
    const haystack = type === 'Orders' ? `${row.orderId} ${row.shippingAddress?.name} ${row.user?.name} ${row.user?.email}` : `${row.name} ${row.email} ${row.slug}`;
    const matched = haystack.toLowerCase().includes(query.toLowerCase());
    return matched && (!inventory || Number(row.stock) <= 5);
  }), [rows, query, type, inventory]);
  const save = async event => {
    event.preventDefault(); const form = new FormData(event.currentTarget); const values = Object.fromEntries(form.entries());
    try {
      if (type === 'Products') {
        values.price = Number(values.price); values.oldPrice = values.oldPrice ? Number(values.oldPrice) : undefined; values.stock = Number(values.stock); values.images = [values.image.trim()]; delete values.image; values.isActive = values.isActive === 'true';
      } else if (type === 'Categories') values.isActive = values.isActive === 'true';
      if (editing?._id) await api.put(`${mutationEndpoint}/${editing._id}`, values); else await api.post(mutationEndpoint, values);
      toast.success(`${type.slice(0, -1)} saved`); setEditing(null); load(); window.dispatchEvent(new Event('shopnest:catalog-changed'));
    } catch (e) { toast.error(e.response?.data?.message || `Could not save ${type.toLowerCase()}.`); }
  };
  const remove = async row => { if (!window.confirm(`Delete “${row.name || row.orderId}”?`)) return; try { await api.delete(`${mutationEndpoint}/${row._id}`); toast.success('Deleted'); load(); window.dispatchEvent(new Event('shopnest:catalog-changed')); } catch (e) { toast.error(e.response?.data?.message || 'Could not delete this record.'); } };
  const changeOrderStatus = async (row, status) => { try { await api.put(`/orders/${row._id}/status`, { status }); setRows(current => current.map(item => item._id === row._id ? { ...item, status } : item)); toast.success('Order status updated'); } catch (e) { toast.error(e.response?.data?.message || 'Could not update order.'); } };
  const retryWhatsApp = async (row, notification) => { try { await api.post(`/admin/orders/${row._id}/whatsapp/${notification._id}/retry`); toast.success('WhatsApp retry queued'); load(); } catch (e) { toast.error(e.response?.data?.message || 'Could not retry WhatsApp notification.'); } };
  const changeCustomer = async row => { try { const { data } = await api.put(`/users/${row._id}/status`, { isActive: !row.isActive }); setRows(current => current.map(item => item._id === row._id ? data : item)); } catch (e) { toast.error(e.response?.data?.message || 'Could not update customer.'); } };
  const title = inventory ? 'Inventory' : type;
  return <section className="sn-admin-records"><div className="sn-admin-records-heading"><div><p className="sn-admin-eyebrow">STORE MANAGEMENT</p><h1>{title}</h1><p>Review and manage your live {title.toLowerCase()} records.</p></div>{['Products', 'Categories'].includes(type) && <button className="sn-admin-button" onClick={() => setEditing({})}><Plus /> Add {type === 'Products' ? 'Product' : 'Category'}</button>}</div>
    <div className="sn-admin-record-toolbar"><label><Search /><input value={query} onChange={event => setQuery(event.target.value)} placeholder={`Search ${title.toLowerCase()}…`} /></label><button onClick={load}>Refresh</button></div>
    {error && <div className="sn-admin-error" role="alert">{error}<button onClick={load}>Retry</button></div>}
    <div className="sn-admin-card sn-admin-record-card"><div className="sn-admin-table-scroll"><table className="sn-admin-table"><thead><tr>{type === 'Products' || inventory ? <><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></> : type === 'Categories' ? <><th>Category</th><th>Description</th><th>Status</th><th>Actions</th></> : type === 'Orders' ? <><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Order Status</th></> : <><th>Customer</th><th>Email</th><th>Joined</th><th>Status</th><th>Actions</th></>}</tr></thead><tbody>{!loading && filtered.map(row => type === 'Products' || inventory ? <tr key={row._id}><td className="sn-admin-product-cell"><img src={row.images?.[0] || '/shopnest-logo.png'} alt="" /><b>{row.name}</b></td><td>{row.category?.name || '—'}</td><td>{money(row.price)}</td><td><span className={`sn-admin-pill ${row.stock <= 5 ? 'pending' : 'delivered'}`}>{row.stock} in stock</span></td><td>{row.isActive ? 'Active' : 'Inactive'}</td><td><button className="sn-admin-icon-button" aria-label={`Edit ${row.name}`} onClick={() => setEditing(row)}><Edit size={16} /></button><button className="sn-admin-icon-button danger" aria-label={`Delete ${row.name}`} onClick={() => remove(row)}><Trash2 size={16} /></button></td></tr> : type === 'Categories' ? <tr key={row._id}><td><b>{row.name}</b></td><td>{row.description || '—'}</td><td>{row.isActive ? 'Active' : 'Inactive'}</td><td><button className="sn-admin-icon-button" aria-label={`Edit ${row.name}`} onClick={() => setEditing(row)}><Edit size={16} /></button><button className="sn-admin-icon-button danger" aria-label={`Delete ${row.name}`} onClick={() => remove(row)}><Trash2 size={16} /></button></td></tr> : type === 'Orders' ? <tr key={row._id}><td>#{row.orderId || row._id.slice(-7)}</td><td>{row.user?.name || row.shippingAddress?.name || 'Customer'}<small className="sn-admin-cell-sub">{row.user?.email || row.shippingAddress?.email}</small></td><td>{row.items?.reduce((sum, item) => sum + Number(item.quantity || 0), 0) || 0}</td><td>{money(row.total)}</td><td><span className={`sn-admin-pill ${String(row.paymentStatus).toLowerCase()}`}>{row.paymentStatus || 'Pending'}</span></td><td><select value={row.status} onChange={event => changeOrderStatus(row, event.target.value)} aria-label="Update order status">{statusOptions.map(status => <option key={status}>{status}</option>)}</select>{row.whatsappNotifications?.map(notification => <div className="sn-admin-whatsapp-note" key={notification._id}><small>WhatsApp ? {notification.type.replaceAll('_', ' ')} ? {notification.status}</small>{notification.recipient && <small>+{String(notification.recipient).replace(/\d(?=\d{4})/g, '?')}</small>}{notification.sentAt && <small>{new Date(notification.sentAt).toLocaleString()}</small>}{notification.error && <small className="sn-admin-whatsapp-error">{notification.error}</small>}{notification.status === 'failed' && <button type="button" className="sn-admin-button secondary" onClick={() => retryWhatsApp(row, notification)}>Retry</button>}</div>)}</td></tr> : <tr key={row._id}><td><b>{row.name}</b></td><td>{row.email}</td><td>{new Date(row.createdAt).toLocaleDateString()}</td><td>{row.isActive ? 'Active' : 'Inactive'}</td><td><button className="sn-admin-button secondary" onClick={() => changeCustomer(row)}>{row.isActive ? 'Deactivate' : 'Activate'}</button><button className="sn-admin-icon-button danger" aria-label={`Delete ${row.name}`} onClick={() => remove(row)}><Trash2 size={16} /></button></td></tr>)}{!loading && !filtered.length && <tr><td colSpan="6" className="sn-admin-empty">No {title.toLowerCase()} found.</td></tr>}</tbody></table>{loading && <p className="sn-admin-empty">Loading {title.toLowerCase()}…</p>}</div></div>
    {editing && (type === 'Products' ? <ProductModal key={editing._id || 'new'} editing={editing} categories={categories} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); window.dispatchEvent(new Event('shopnest:catalog-changed')); }} /> : <CategoryModal key={editing._id || 'new'} editing={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); window.dispatchEvent(new Event('shopnest:catalog-changed')); }} />)}
  </section>;
}

export function AdminReports() {
  const [period, setPeriod] = useState('month');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api.get('/admin/dashboard', { params: { period } }).then(({ data: result }) => active && setData(result)).catch(e => active && setError(e.response?.data?.message || 'Could not load reports.'));
    return () => { active = false; };
  }, [period]);
  const download = () => {
    if (!data) return;
    const rows = [['Date', 'Orders', 'Paid sales'], ...(data.salesTrend || []).map(row => [row._id, row.orders, row.sales])];
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `shopnest-sales-${period}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };
  return <section className="sn-admin-records"><div className="sn-admin-records-heading"><div><p className="sn-admin-eyebrow">STORE PERFORMANCE</p><h1>Sales & Reports</h1><p>Live sales and order information from your ShopNest database.</p></div><button className="sn-admin-button" onClick={download}>Export CSV</button></div>{error && <div className="sn-admin-error" role="alert">{error}</div>}<div className="sn-admin-record-toolbar"><label><ChartNoAxesCombined /><span>Reporting period</span></label><select value={period} onChange={event => setPeriod(event.target.value)}><option value="today">Today</option><option value="week">Week</option><option value="month">Month</option><option value="year">Year</option></select></div><div className="sn-admin-stat-grid">{[['Total Sales', money(data?.summary?.sales)], ['Total Orders', data?.summary?.orders ?? '—'], ['Total Customers', data?.summary?.customers ?? '—'], ['Total Products', data?.summary?.products ?? '—']].map(([label, value]) => <article className="sn-admin-stat-card" key={label}><div><span className="sn-admin-stat-label">{label}</span><strong>{value}</strong><small>Live database total</small></div><i className="sn-admin-stat-decoration" /></article>)}</div><div className="sn-admin-card sn-admin-report-table"><h2>Sales by date</h2><div className="sn-admin-table-scroll"><table className="sn-admin-table"><thead><tr><th>Date</th><th>Paid orders</th><th>Sales amount</th></tr></thead><tbody>{(data?.salesTrend || []).map(row => <tr key={row._id}><td>{row._id}</td><td>{row.orders}</td><td>{money(row.sales)}</td></tr>)}{!data?.salesTrend?.length && <tr><td colSpan="3" className="sn-admin-empty">No paid sales recorded for this period.</td></tr>}</tbody></table></div></div></section>;
}

export function AdminPayments() {
  const [orders, setOrders] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [summaryPeriod, setSummaryPeriod] = useState('month');
  const [trendPeriod, setTrendPeriod] = useState('month');
  const [showAllTransactions, setShowAllTransactions] = useState(false);

  useEffect(() => {
    let active = true;
    setError('');
    Promise.all([api.get('/orders'), api.get('/admin/returns')])
      .then(([ordersResponse, refundsResponse]) => {
        if (!active) return;
        setOrders(Array.isArray(ordersResponse.data) ? ordersResponse.data : []);
        setRefunds(Array.isArray(refundsResponse.data) ? refundsResponse.data : []);
      })
      .catch(e => { if (active) setError(e.response?.data?.message || 'Could not load payment and refund records.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  const periodBounds = period => {
    const now = new Date();
    const start = new Date(now);
    const end = new Date(now);
    const previousStart = new Date(now);
    if (period === 'today') {
      start.setHours(0, 0, 0, 0);
      end.setTime(start.getTime()); end.setDate(end.getDate() + 1);
      previousStart.setTime(start.getTime()); previousStart.setDate(previousStart.getDate() - 1);
    } else if (period === 'week') {
      start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      end.setTime(start.getTime()); end.setDate(end.getDate() + 7);
      previousStart.setTime(start.getTime()); previousStart.setDate(previousStart.getDate() - 7);
    } else if (period === 'year') {
      start.setMonth(0, 1); start.setHours(0, 0, 0, 0);
      end.setTime(start.getTime()); end.setFullYear(end.getFullYear() + 1);
      previousStart.setTime(start.getTime()); previousStart.setFullYear(previousStart.getFullYear() - 1);
    } else {
      start.setDate(1); start.setHours(0, 0, 0, 0);
      end.setTime(start.getTime()); end.setMonth(end.getMonth() + 1);
      previousStart.setTime(start.getTime()); previousStart.setMonth(previousStart.getMonth() - 1);
    }
    return { start, end, previousStart, previousEnd: start };
  };
  const amountOf = record => Number(record?.total || 0);
  const orderDate = order => order?.createdAt ? new Date(order.createdAt) : null;
  const refundDate = refund => refund?.refundDate || refund?.updatedAt || refund?.createdAt ? new Date(refund.refundDate || refund.updatedAt || refund.createdAt) : null;
  const isInRange = (date, start, end) => date && !Number.isNaN(date.getTime()) && date >= start && date < end;
  const isSuccessful = order => ['paid', 'success', 'successful', 'completed'].includes(String(order?.paymentStatus || '').toLowerCase());
  const isFailed = order => ['failed', 'failure', 'declined'].includes(String(order?.paymentStatus || '').toLowerCase());
  const isRefunded = refund => String(refund?.status || '').toLowerCase() === 'refunded' && String(refund?.refundStatus || '').toLowerCase() === 'refunded';
  const summary = useMemo(() => {
    const bounds = periodBounds(summaryPeriod);
    const currentOrders = orders.filter(order => isInRange(orderDate(order), bounds.start, bounds.end));
    const previousOrders = orders.filter(order => isInRange(orderDate(order), bounds.previousStart, bounds.previousEnd));
    const currentRefunds = refunds.filter(refund => isRefunded(refund) && isInRange(refundDate(refund), bounds.start, bounds.end));
    const previousRefunds = refunds.filter(refund => isRefunded(refund) && isInRange(refundDate(refund), bounds.previousStart, bounds.previousEnd));
    const sumOrders = (rows, predicate) => rows.filter(predicate).reduce((sum, row) => sum + amountOf(row), 0);
    const sumRefunds = rows => rows.reduce((sum, row) => sum + Number(row.refundAmount || 0), 0);
    const values = [
      { key: 'total', label: 'Total Payments', icon: CircleDollarSign, tone: 'green', current: sumOrders(currentOrders, order => isSuccessful(order) || isFailed(order)), previous: sumOrders(previousOrders, order => isSuccessful(order) || isFailed(order)), priorRows: previousOrders.filter(order => isSuccessful(order) || isFailed(order)).length },
      { key: 'successful', label: 'Successful', icon: CircleCheck, tone: 'green', current: sumOrders(currentOrders, isSuccessful), previous: sumOrders(previousOrders, isSuccessful), priorRows: previousOrders.filter(isSuccessful).length },
      { key: 'failed', label: 'Failed', icon: CircleX, tone: 'red', current: sumOrders(currentOrders, isFailed), previous: sumOrders(previousOrders, isFailed), priorRows: previousOrders.filter(isFailed).length },
      { key: 'refunded', label: 'Refunded', icon: RefreshCw, tone: 'amber', current: sumRefunds(currentRefunds), previous: sumRefunds(previousRefunds), priorRows: previousRefunds.length }
    ];
    return values.map(item => ({ ...item, change: item.priorRows && item.previous > 0 ? ((item.current - item.previous) / item.previous) * 100 : null }));
  }, [orders, refunds, summaryPeriod]);

  const currentPeriodPaid = useMemo(() => {
    const bounds = periodBounds(summaryPeriod);
    return orders.filter(order => isSuccessful(order) && isInRange(orderDate(order), bounds.start, bounds.end));
  }, [orders, summaryPeriod]);
  const methodData = useMemo(() => {
    const standardMethods = ['UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Wallet'];
    const group = raw => {
      const value = String(raw || 'Other').trim();
      const normalized = value.toLowerCase();
      if (normalized.includes('upi')) return 'UPI';
      if (normalized.includes('credit') && !normalized.includes('debit')) return 'Credit Card';
      if (normalized.includes('debit') && !normalized.includes('credit')) return 'Debit Card';
      if (normalized.includes('net banking')) return 'Net Banking';
      if (normalized.includes('wallet')) return 'Wallet';
      return value || 'Other';
    };
    const totals = new Map();
    for (const order of currentPeriodPaid) {
      const method = group(order.paymentMethod);
      totals.set(method, (totals.get(method) || 0) + amountOf(order));
    }
    const extraMethods = [...totals.keys()].filter(method => !standardMethods.includes(method));
    const methods = [...standardMethods, ...extraMethods].map((name, index) => ({ name, amount: totals.get(name) || 0, color: ['#258b37', '#8bcf4d', '#f0cf77', '#b7df74', '#cce9a7', '#6aa979', '#a6b8a3'][index % 7] }));
    const total = methods.reduce((sum, method) => sum + method.amount, 0);
    return { methods, total };
  }, [currentPeriodPaid]);
  const trendData = useMemo(() => {
    const now = new Date();
    const bins = [];
    if (trendPeriod === 'today') {
      const start = new Date(now); start.setHours(0, 0, 0, 0);
      for (let hour = 0; hour < 24; hour += 3) {
        const binStart = new Date(start); binStart.setHours(hour);
        const binEnd = new Date(binStart); binEnd.setHours(hour + 3);
        bins.push({ start: binStart, end: binEnd, label: binStart.toLocaleTimeString([], { hour: 'numeric' }) });
      }
    } else if (trendPeriod === 'week') {
      const end = new Date(now); end.setHours(0, 0, 0, 0); end.setDate(end.getDate() + 1);
      for (let offset = 6; offset >= 0; offset--) {
        const binStart = new Date(end); binStart.setDate(binStart.getDate() - offset - 1);
        const binEnd = new Date(binStart); binEnd.setDate(binEnd.getDate() + 1);
        bins.push({ start: binStart, end: binEnd, label: binStart.toLocaleDateString(undefined, { weekday: 'short' }) });
      }
    } else {
      const firstMonth = trendPeriod === 'year' ? 0 : now.getMonth() - 5;
      const count = trendPeriod === 'year' ? 12 : 6;
      for (let index = 0; index < count; index++) {
        const binStart = new Date(now.getFullYear(), firstMonth + index, 1);
        const binEnd = new Date(now.getFullYear(), firstMonth + index + 1, 1);
        bins.push({ start: binStart, end: binEnd, label: binStart.toLocaleDateString(undefined, { month: 'short' }) });
      }
    }
    const paid = orders.filter(isSuccessful);
    return {
      hasData: paid.some(order => isInRange(orderDate(order), bins[0]?.start, bins[bins.length - 1]?.end)),
      points: bins.map(bin => ({ ...bin, amount: paid.filter(order => isInRange(orderDate(order), bin.start, bin.end)).reduce((sum, order) => sum + amountOf(order), 0) }))
    };
  }, [orders, trendPeriod]);

  const transactions = useMemo(() => {
    const orderRows = orders.map(order => {
      const rawStatus = String(order.paymentStatus || 'Pending');
      const value = rawStatus.toLowerCase();
      const status = ['paid', 'success', 'successful', 'completed'].includes(value) ? 'Success' : ['failed', 'failure', 'declined'].includes(value) ? 'Failed' : rawStatus;
      return { key: `order-${order._id}`, transactionId: order.transactionId || order.paymentId || order.paymentReference || 'Not recorded', orderId: order.orderId || order._id, customer: order.user?.name || order.shippingAddress?.name || '—', amount: amountOf(order), method: order.paymentMethod || '—', status, date: orderDate(order) };
    });
    const refundRows = refunds.filter(isRefunded).map(refund => ({ key: `refund-${refund._id}`, transactionId: refund.refundReferenceId || 'Not recorded', orderId: refund.orderId || '—', customer: refund.customerName || '—', amount: Number(refund.refundAmount || 0), method: refund.refundMethod || refund.paymentMethod || '—', status: 'Refunded', date: refundDate(refund) }));
    return [...orderRows, ...refundRows].sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0));
  }, [orders, refunds]);
  const visibleTransactions = showAllTransactions ? transactions : transactions.slice(0, 5);
  const periodLabel = { today: 'Today', week: 'This Week', month: 'This Month', year: 'This Year' };
  const renderChange = item => item.change === null
    ? <span className="sn-payment-change neutral">Change unavailable</span>
    : <span className={`sn-payment-change ${((item.tone === 'green' && item.change >= 0) || (item.tone !== 'green' && item.change <= 0)) ? 'positive' : 'negative'}`}>{item.change >= 0 ? <ArrowUpRight /> : <ArrowDownRight />}{Math.abs(item.change).toFixed(1)}%</span>;

  return <section className="sn-admin-records sn-admin-payments">
    <div className="sn-payment-page-heading">
      <div><p className="sn-admin-eyebrow">PAYMENT OVERVIEW</p><h1>Payments</h1><p>Manage and track all customer payments, transactions and refunds.</p></div>
      <div className="sn-payment-page-actions"><label className="sn-payment-period"><CalendarDays /><select aria-label="Summary date range" value={summaryPeriod} onChange={event => setSummaryPeriod(event.target.value)}>{Object.entries(periodLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
    </div>
    {error && <div className="sn-admin-error" role="alert">{error}<button type="button" onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>Retry</button></div>}
    <div className="sn-payment-stat-grid">{summary.map(item => <article className={`sn-payment-stat-card ${item.tone}`} key={item.key}><span className="sn-payment-stat-icon"><item.icon /></span><div className="sn-payment-stat-copy"><span className="sn-payment-stat-label">{item.label}</span><strong>{loading ? '—' : money(item.current)}</strong>{renderChange(item)}</div></article>)}</div>
    <div className="sn-payment-analytics-grid">
      <section className="sn-admin-card sn-payment-chart-card"><header className="sn-payment-card-heading"><h2>Payment Trends</h2><div className="sn-payment-segmented" aria-label="Payment trend period">{[['today', 'Today'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year']].map(([key, label]) => <button type="button" key={key} className={trendPeriod === key ? 'active' : ''} onClick={() => setTrendPeriod(key)}>{label}</button>)}</div></header>
        {loading ? <p className="sn-payment-empty">Loading payment trends…</p> : trendData.hasData ? <div className="sn-payment-trend-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trendData.points} margin={{ top: 12, right: 14, left: 5, bottom: 0 }}><defs><linearGradient id="snPaymentTrendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#63b85a" stopOpacity={.3} /><stop offset="95%" stopColor="#dff1d9" stopOpacity={.08} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#e9eee7" strokeDasharray="3 4" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#748075', fontSize: 11 }} minTickGap={12} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#748075', fontSize: 10 }} tickFormatter={value => value >= 100000 ? `₹${(value / 100000).toFixed(value % 100000 ? 1 : 0)}L` : `₹${(value / 1000).toFixed(value % 1000 ? 1 : 0)}k`} width={58} /><Tooltip formatter={value => [money(value), 'Successful payments']} labelStyle={{ color: '#26352a' }} contentStyle={{ border: '1px solid #e5ece2', borderRadius: 10, boxShadow: '0 5px 18px #20352012' }} /><Area type="monotone" dataKey="amount" stroke="#24843a" strokeWidth={2.5} fill="url(#snPaymentTrendFill)" dot={{ r: 3.5, fill: '#fff', stroke: '#24843a', strokeWidth: 2 }} activeDot={{ r: 5 }} /></AreaChart></ResponsiveContainer></div> : <p className="sn-payment-empty">No successful payments in this period.</p>}
      </section>
      <section className="sn-admin-card sn-payment-chart-card"><header className="sn-payment-card-heading"><h2>Payment Methods</h2><span className="sn-payment-method-caption">{periodLabel[summaryPeriod]}</span></header>
        {loading ? <p className="sn-payment-empty">Loading payment methods…</p> : methodData.total > 0 ? <div className="sn-payment-methods-body"><div className="sn-payment-donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={methodData.methods.filter(method => method.amount > 0)} dataKey="amount" nameKey="name" innerRadius="65%" outerRadius="88%" paddingAngle={2} stroke="none">{methodData.methods.filter(method => method.amount > 0).map(method => <Cell key={method.name} fill={method.color} />)}</Pie><Tooltip formatter={value => [money(value), 'Successful payments']} /></PieChart></ResponsiveContainer><div className="sn-payment-donut-total"><strong>{money(methodData.total)}</strong><span>Successful payments</span></div></div><div className="sn-payment-method-legend">{methodData.methods.map(method => <div key={method.name}><i style={{ background: method.color }} /><span>{method.name}</span><b>{Math.round(method.amount / methodData.total * 100)}%</b></div>)}</div></div> : <p className="sn-payment-empty">No successful payment methods recorded for this period.</p>}
      </section>
    </div>
    <section className="sn-admin-card sn-payment-transactions-card"><header className="sn-payment-transactions-heading"><div><h2>Recent Transactions</h2><p>Order payments and verified refunds from ShopNest records.</p></div><button type="button" className="sn-payment-view-all" onClick={() => setShowAllTransactions(value => !value)}>{showAllTransactions ? 'Show Recent' : 'View All'} <ArrowUpRight /></button></header>
      <div className="sn-admin-table-scroll"><table className="sn-admin-table sn-payment-table"><thead><tr><th>Transaction ID</th><th>Order ID</th><th>Customer</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th></tr></thead><tbody>
        {!loading && visibleTransactions.map(row => <tr key={row.key}><td className={row.transactionId === 'Not recorded' ? 'sn-payment-id-missing' : ''}>{row.transactionId}</td><td>#{row.orderId}</td><td>{row.customer}</td><td>{money(row.amount)}</td><td>{row.method}</td><td><span className={`sn-payment-status ${row.status.toLowerCase().replaceAll(' ', '-')}`}>{row.status}</span></td><td>{row.date && !Number.isNaN(row.date.getTime()) ? row.date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</td></tr>)}
        {!loading && !visibleTransactions.length && <tr><td colSpan="7" className="sn-admin-empty">No transaction records are available.</td></tr>}
      </tbody></table>{loading && <p className="sn-payment-empty">Loading transactions…</p>}</div>
    </section>
  </section>;
}

export function AdminSettings() {
  const [values, setValues] = useState({ storeName: '', contactEmail: '', contactNumber: '', businessAddress: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => { api.get('/admin/settings').then(({ data }) => setValues({ storeName: data.storeName || '', contactEmail: data.contactEmail || '', contactNumber: data.contactNumber || '', businessAddress: data.businessAddress || '' })).catch(e => toast.error(e.response?.data?.message || 'Could not load store settings.')).finally(() => setLoading(false)); }, []);
  const submit = async event => { event.preventDefault(); setSaving(true); try { const { data } = await api.put('/admin/settings', values); setValues({ storeName: data.storeName || '', contactEmail: data.contactEmail || '', contactNumber: data.contactNumber || '', businessAddress: data.businessAddress || '' }); toast.success('Store settings saved'); } catch (e) { toast.error(e.response?.data?.message || 'Could not save settings.'); } finally { setSaving(false); } };
  const fields = [
    { key: 'storeName', label: 'Store name', type: 'text', required: true, full: true, placeholder: 'Enter store name' },
    { key: 'contactEmail', label: 'Contact email', type: 'email', required: true, placeholder: 'support@example.com' },
    { key: 'contactNumber', label: 'Contact number', type: 'tel', required: true, placeholder: '+91 98765 43210' },
    { key: 'businessAddress', label: 'Business address', type: 'textarea', required: false, full: true, placeholder: 'Enter business address' }
  ];
  return <section className="sn-admin-records"><div className="sn-admin-records-heading"><div><p className="sn-admin-eyebrow">ADMINISTRATION</p><h1>Settings</h1><p>Store contact details saved to the database.</p></div></div><form className="sn-admin-card sn-admin-settings-form" onSubmit={submit}>{fields.map(({ key, label, type, required, full, placeholder }) => <label key={key} className={full ? 'sn-admin-settings-full' : undefined}><span>{label}</span>{type === 'textarea' ? <textarea rows={3} required={required} disabled={loading} placeholder={placeholder} value={values[key]} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} /> : <input type={type} required={required} disabled={loading} placeholder={placeholder} value={values[key]} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} />}</label>)}<div className="sn-admin-settings-actions"><button className="sn-admin-button" type="submit" disabled={loading || saving}>{saving ? 'Saving…' : 'Save settings'}</button></div></form></section>;
}
