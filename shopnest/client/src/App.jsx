import React, { useMemo, useState, useEffect, createContext, useContext, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Routes, Route, Link, Outlet, useNavigate, useParams, useLocation, useSearchParams, Navigate } from 'react-router-dom';
import { Search, Heart, User, ShoppingCart, Menu, X, ShoppingBag, ChevronDown, Plus, Minus, Trash2, Star, ArrowRight, Truck, ShieldCheck, RotateCcw, Leaf, Package, LayoutDashboard, Tags, ClipboardList, ClipboardCheck, Users, ChartNoAxesCombined, Settings, LogOut, Eye, EyeOff, Edit, Mail, Phone, MapPin, Check, CreditCard, Wallet, Building2, TicketPercent, CheckCircle2, ArrowLeft, Headset, Send, Instagram, Facebook, Youtube, Linkedin, ArrowUpRight, Target, Gem, BadgeCheck, Handshake, Home as HomeIcon, Bell, Shield, LockKeyhole, Headphones, UserCog, ChevronRight, Shirt, Laptop } from 'lucide-react';
import { categories as seededCategories, money } from './data';
import { toast } from 'react-toastify';
import api from "./services/api";
import { AdminLayout, Dashboard, AdminTable, AdminPayments as PaymentsPage, AdminReports as Reports, AdminSettings as SettingsPage } from './AdminDashboard';
import CalendarPage from './CalendarPage';
import CustomerReturns from './CustomerReturns';
import ReturnsPage from './ReturnsPage';
import './auth-otp.css';
import './shop-hero.css';
import './contact-hero.css';
import './category-hero.css';
const whatsappBusinessNumber = String(import.meta.env.VITE_WHATSAPP_BUSINESS_NUMBER || '').replace(/\D/g, '');
const whatsappSupportUrl = `https://wa.me/${whatsappBusinessNumber}?text=${encodeURIComponent('Hello ShopNest! I need assistance with your products and services.')}`;
const Store = createContext(null);
const useStore = () => useContext(Store);
const normalizeSubcategoryKey = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘']/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bmens\b/g, 'men').replace(/\bwomens\b/g, 'women').replace(/\bkids\b/g, 'kid').replace(/\bbags\b/g, 'bag').replace(/\baccessories\b/g, 'accessory').replace(/\bshoes\b/g, 'shoe');
const fashionSubcategories = [
  { label: "Men's Clothing", keys: ['men', 'men clothing', 'man', 'man clothing'] },
  { label: "Women's Clothing", keys: ['women', 'women clothing', 'woman', 'woman clothing'] },
  { label: "Kids' Clothing", keys: ['kid', 'kid clothing', 'child', 'child clothing', 'children', 'children clothing'] },
  { label: 'Footwear', keys: ['footwear', 'shoe', 'boot', 'sneaker', 'sandal', 'pump', 'loafer', 'flat'] },
  { label: 'Bags & Accessories', keys: ['bag', 'bag and accessory', 'accessory', 'fashion accessory'] }
];
const canonicalFashionSubcategory = value => {
  const key = normalizeSubcategoryKey(value);
  return fashionSubcategories.find(item => item.keys.includes(key))?.label || '';
};
const fashionSubcategoryUrl = (category, subcategory) => `/shop?category=${encodeURIComponent(category)}&subcategory=${encodeURIComponent(subcategory)}`;
const inferFashionSubcategory = product => {
  const explicit = canonicalFashionSubcategory(product?.subcategory);
  if (explicit) return explicit;
  const category = typeof product?.category === 'object' ? product.category?.name : product?.category;
  if (normalizeSubcategoryKey(category) !== 'fashion') return '';
  const imagePaths = [...(Array.isArray(product?.images) ? product.images : []), product?.image || ''].join(' ').replace(/\\/g, '/').toLowerCase();
  const nameAndSlug = `${product?.name || ''} ${product?.slug || ''}`.toLowerCase();
  if (imagePaths.includes('/kids-clothing/') || /\b(kids?|children|girls?)\b/.test(nameAndSlug)) return "Kids' Clothing";
  if (imagePaths.includes('/mens-clothing/') || /\bmens?[- '\u2019]/.test(nameAndSlug)) return "Men's Clothing";
  if (imagePaths.includes('/womens-clothing/') || /\b(womens?|ladies)[- '\u2019]/.test(nameAndSlug)) return "Women's Clothing";
  if (imagePaths.includes('/footwear/') || /\b(shoes?|boots?|sneakers?|sandals?|pumps?|loafers?|flats?)\b/.test(nameAndSlug)) return 'Footwear';
  if (imagePaths.includes('/bags/') || /\b(bags?|handbags?|accessories|wallets?|belts?)\b/.test(nameAndSlug)) return 'Bags & Accessories';
  return '';
};
const normalizeSearchText = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘']/g, '');
const normalizeProduct = product => ({ id: String(product?._id || product?.id || ''), _id: String(product?._id || product?.id || ''), name: product?.name || '', category: typeof product?.category === 'object' ? product.category?.name : product?.category || '', subcategory: inferFashionSubcategory(product), price: Number(product?.price || 0), oldPrice: Number(product?.oldPrice || 0), rating: Number(product?.rating || 0), reviews: Number(product?.reviewCount ?? product?.reviews ?? 0), image: product?.images?.[0] || product?.image || '', tag: Number(product?.oldPrice) > Number(product?.price) ? `${Math.round((1 - Number(product.price) / Number(product.oldPrice)) * 100)}% OFF` : '', description: product?.description || '', colors: product?.colors || [], sizes: product?.sizes || [], stock: Number(product?.stock || 0), isNew: product?.isNew === true, bestSeller: product?.bestSeller === true });
function ScrollToTop() { const { pathname } = useLocation(); useEffect(() => { window.scrollTo(0, 0) }, [pathname]); return null }
function NotFound() { return <div className="wrap page empty"><Package size={42} /><h2>Page not found</h2><p>The page you are looking for does not exist or has been moved.</p><div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}><Link className="btn" to="/">Go Home</Link><Link className="btn btn-light" to="/shop">Browse Shop</Link></div></div> }
// function ProtectedRoute({ children }) {
//   const { user, authLoading } = useStore();

//   if (authLoading) {
//     return null;
//   }

//   if (!user || !localStorage.getItem("sn-token")) {
//     return <Navigate to="/login" replace />;
//   }

//   return children;
// }
function ProtectedRoute({ children, allowedRoles }) {
  const { user, authLoading } = useStore();
  const location = useLocation();

  if (authLoading) {
    return null;
  }

  const token = localStorage.getItem("sn-token");

  if (!user || !token) {
    return (
      <Navigate
        to={location.pathname.startsWith('/admin') ? '/admin/login' : '/login'}
        state={{ from: `${location.pathname}${location.search}` }}
        replace
      />
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === 'admin' ? '/admin/dashboard' : '/'} replace />;
  }

  return children;
}

function AdminRoute({ children }) {
  const { user, authLoading } = useStore();
  const location = useLocation();
  if (authLoading) return <main className="sn-admin-gate">Checking administrator access…</main>;
  if (!user || !localStorage.getItem('sn-token')) {
    return <Navigate to="/admin/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  if (user.role !== 'admin' || user.isActive === false) return <Navigate to="/" replace />;
  return React.cloneElement(children, { adminUser: user });
}
function App() {
  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem('sn-cart') || '[]'));
  const [wish, setWish] = useState(() => JSON.parse(localStorage.getItem('sn-wish') || '[]'));
  const [cartOwner, setCartOwner] = useState(() => localStorage.getItem('sn-cart-owner') || 'guest');
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [catalog, setCatalog] = useState([]);
  const [catalogCategories, setCatalogCategories] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  const refreshCatalog = () => Promise.all([api.get('/products'), api.get('/categories')]).then(([productResponse, categoryResponse]) => { setCatalog((productResponse.data || []).map(normalizeProduct)); setCatalogCategories(categoryResponse.data || []); setCatalogError(''); }).catch(error => setCatalogError(error.response?.data?.message || 'Unable to load the store catalog.')).finally(() => setCatalogLoading(false));
  useEffect(() => { refreshCatalog(); const handleCatalogChange = () => refreshCatalog(); window.addEventListener('shopnest:catalog-changed', handleCatalogChange); return () => window.removeEventListener('shopnest:catalog-changed', handleCatalogChange) }, []);

  useEffect(() => localStorage.setItem('sn-cart', JSON.stringify(cart)), [cart]);
  useEffect(() => localStorage.setItem('sn-cart-owner', cartOwner), [cartOwner]);
  useEffect(() => localStorage.setItem('sn-wish', JSON.stringify(wish)), [wish]);
  useEffect(() => user ? localStorage.setItem('sn-user', JSON.stringify(user)) : localStorage.removeItem('sn-user'), [user]);
  useEffect(() => {
    const verifyUser = async () => {
      const token = localStorage.getItem("sn-token");

      if (!token) {
        setUser(null);
        setAuthLoading(false);
        return;
      }

      try {
        const response = await api.get("/auth/me");
        const verifiedUser = response.data;
        if (!verifiedUser || !['admin', 'user'].includes(verifiedUser.role) || verifiedUser.isActive === false) {
          throw new Error('The authenticated account is not active.');
        }
        setUser(verifiedUser);
      } catch (error) {
        localStorage.removeItem("sn-token");
        localStorage.removeItem("sn-user");
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    };

    verifyUser();
  }, []);
  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setCart([]);
      setWish([]);
      setCartOwner('guest');
    };
    window.addEventListener('sn-unauthorized', handleUnauthorized);
    return () => window.removeEventListener('sn-unauthorized', handleUnauthorized);
  }, []);
  useEffect(() => { if (authLoading || catalogLoading) return; if (!user || user.role === 'admin') { return; } const owner = String(user.id || user._id); let active = true; api.get('/cart').then(({ data }) => { if (!active) return; const remote = (data?.items || []).filter(item => item.product).map(item => ({ ...normalizeProduct(item.product), qty: Number(item.quantity || 1) })); let merged = remote; if (cartOwner === 'guest' && cart.length) { const remoteIds = new Set(remote.map(item => item.id)); const guests = cart.map(item => catalog.find(product => product.id === String(item.id || item._id))).filter(Boolean).filter(item => !remoteIds.has(item.id)).map(item => ({ ...item, qty: Math.min(item.stock, Number(cart.find(saved => String(saved.id || saved._id) === item.id)?.qty || 1)) })).filter(item => item.qty > 0); merged = [...remote, ...guests]; } setCart(merged); setCartOwner(owner); }).catch(() => { if (active) toast.error('Unable to load your saved cart. Please refresh and try again.'); }).finally(() => { }); return () => { active = false } }, [authLoading, catalogLoading, user?.id, user?._id, user?.role]);
  useEffect(() => { if (authLoading || !user || user.role === 'admin' || cartOwner !== String(user.id || user._id)) return; api.put('/cart', { items: cart.map(item => ({ productId: String(item._id || item.id), quantity: Number(item.qty || 1) })) }).catch(error => toast.error(error.response?.data?.message || 'Cart changes could not be saved.')); }, [cart, cartOwner, authLoading, user?.id, user?._id, user?.role]);
  useEffect(() => { if (!user || user.role === 'admin') return; let active = true; const guestWishIds = cartOwner === 'guest' ? wish.map(item => String(item._id || item.id)).filter(id => /^[0-9a-f]{24}$/i.test(id)) : []; Promise.resolve().then(async () => { if (guestWishIds.length) { for (const wid of guestWishIds) { await api.post(`/wishlist/${wid}`).catch(() => { }); } } const { data } = await api.get('/wishlist'); if (!active) return; const remote = (data?.products || []).filter(Boolean).map(normalizeProduct); setWish(remote); }).catch(() => { }); return () => { active = false } }, [user?.id, user?._id, user?.role]);
  const logout = () => { localStorage.removeItem('sn-token'); localStorage.removeItem('sn-user'); localStorage.removeItem('sn-cart'); localStorage.removeItem('sn-wish'); localStorage.removeItem('sn-cart-owner'); setUser(null); setCart([]); setWish([]); setCartOwner('guest'); };
  const add = (p, quantity = 1) => { if (!p?._id && !/^[0-9a-f]{24}$/i.test(String(p?.id || ''))) { toast.error('This product is not available in the catalog.'); return; } const qtyToAdd = Math.max(1, Number(quantity || 1)); const id = String(p._id || p.id); const existing = cart.find(item => String(item._id || item.id) === id); const nextQty = Number(existing?.qty || 0) + qtyToAdd; if (Number(p.stock) <= Number(existing?.qty || 0)) { toast.error('This item is out of stock.'); return; } const clampedQty = Math.min(Number(p.stock), nextQty); setCart(current => { const found = current.find(item => String(item._id || item.id) === id); return found ? current.map(item => String(item._id || item.id) === id ? { ...item, qty: Math.min(Number(p.stock), item.qty + qtyToAdd) } : item) : [...current, { ...p, id, _id: id, qty: clampedQty }] }); toast.success('Added to cart') };
  const toggle = (p) => { const id = String(p._id || p.id); const removing = wish.some(item => String(item._id || item.id) === id); setWish(current => removing ? current.filter(item => String(item._id || item.id) !== id) : [...current, p]); if (user && /^[0-9a-f]{24}$/i.test(id)) api.post(`/wishlist/${id}`).catch(error => toast.error(error.response?.data?.message || 'Wishlist changes could not be saved.')); toast.success(removing ? 'Removed from wishlist' : 'Added to wishlist') };
  const value = {
    cart,
    setCart,
    wish,
    setWish,
    catalog,
    catalogCategories,
    catalogLoading,
    catalogError,
    refreshCatalog,
    user,
    setUser,
    authLoading,
    logout,
    add,
    toggle
  };
  return <Store.Provider value={value}><ScrollToTop /><Routes>
    <Route element={<AuthenticationLayout />}><Route path="/login" element={<Auth type="login" />} /><Route path="/admin/login" element={<Auth type="admin-login" />} /><Route path="/register" element={<Auth type="register" />} /><Route path="/forgot-password" element={<Auth type="forgot" />} /></Route>
    <Route element={<SiteLayout />}><Route path="/" element={<Home />} /><Route path="/shop" element={<Shop />} /><Route path="/product/:id" element={<Product />} /><Route path="/cart" element={<Cart />} />
      <Route
        path="/checkout"
        element={
          <ProtectedRoute allowedRoles={['user', 'admin']}>
            <Checkout />
          </ProtectedRoute>
        }
      />
      
      

      <Route path="/account" element={<ProtectedRoute allowedRoles={['user', 'admin']}><Profile /></ProtectedRoute>} />
      <Route path="/account/:section" element={<ProtectedRoute allowedRoles={['user', 'admin']}><Profile /></ProtectedRoute>} />

      <Route
        path="/profile"
        element={<ProtectedRoute allowedRoles={['user', 'admin']}><Profile /></ProtectedRoute>}
      />

      <Route
        path="/addresses"
        element={<ProtectedRoute allowedRoles={['user', 'admin']}><Addresses /></ProtectedRoute>}
      />

      <Route
        path="/orders"
        element={<ProtectedRoute allowedRoles={['user', 'admin']}><Orders /></ProtectedRoute>}
      />

      <Route
        path="/orders/:id"
        element={<ProtectedRoute allowedRoles={['user', 'admin']}><OrderDetail /></ProtectedRoute>}
      />

      <Route
        path="/wishlist"
        element={<ProtectedRoute allowedRoles={['user', 'admin']}><Wishlist /></ProtectedRoute>}
      />
      <Route
        path="/privacy-policy"
        element={
          <PolicyPage
            title="Privacy Policy"
            description="Learn how ShopNest collects, uses and protects your personal information."
            sections={[
              {
                heading: "Information We Collect",
                content: "We may collect your name, email address, contact details and delivery information when you use our website."
              },
              {
                heading: "How We Use Your Information",
                content: "Your information is used to process orders, provide customer support and improve your shopping experience."
              },
              {
                heading: "Data Protection",
                content: "We take reasonable steps to protect your personal information from unauthorized access or misuse."
              }
            ]}
          />
        }
      />
      <Route path="/order-success/:id" element={<ProtectedRoute allowedRoles={['user', 'admin']}><OrderSuccess /></ProtectedRoute>} />

      <Route
        path="/terms-and-conditions"
        element={
          <PolicyPage
            title="Terms & Conditions"
            description="Please read these terms before using the ShopNest website."
            sections={[
              {
                heading: "Website Usage",
                content: "Users must provide accurate information and use the website for lawful purposes."
              },
              {
                heading: "Orders and Payments",
                content: "Orders are subject to product availability and applicable payment confirmation."
              },
              {
                heading: "Changes to Terms",
                content: "ShopNest may update these terms when necessary."
              }
            ]}
          />
        }
      />

      <Route
        path="/return-policy"
        element={
          <PolicyPage
            title="Return Policy"
            description="Our return policy explains how customers can request a product return."
            sections={[
              {
                heading: "Return Eligibility",
                content: "Products may be eligible for return subject to their condition and the applicable return period."
              },
              {
                heading: "Return Process",
                content: "Customers can contact our support team with their order details to request a return."
              },
              {
                heading: "Refunds",
                content: "Approved refunds will be processed according to the applicable payment and refund procedure."
              }
            ]}
          />
        }
      />

      <Route
        path="/cancellation-policy"
        element={
          <PolicyPage
            title="Cancellation Policy"
            description="Understand how to request cancellation of your ShopNest order."
            sections={[
              {
                heading: "Order Cancellation",
                content: "Customers may request cancellation before an order is processed or dispatched."
              },
              {
                heading: "Cancellation Requests",
                content: "Contact customer support with your order details to request cancellation."
              },
              {
                heading: "Refund Processing",
                content: "Eligible payments will be refunded according to the applicable refund procedure."
              }
            ]}
          />
        }
      />
      <Route path="/categories" element={<CategoryPage />} />
      <Route path="/categories/:name" element={<CategoryPage />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="*" element={<NotFound />} />
    </Route>

    <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}><Route index element={<Navigate to="/admin/dashboard" replace />} /><Route path="dashboard" element={<Dashboard />} /><Route path="products" element={<AdminTable type="Products" />} /><Route path="products/add" element={<AdminTable type="Products" />} /><Route path="products/edit/:id" element={<AdminTable type="Products" />} /><Route path="inventory" element={<AdminTable type="Inventory" />} /><Route path="categories" element={<AdminTable type="Categories" />} /><Route path="orders" element={<AdminTable type="Orders" />} /><Route path="customers" element={<AdminTable type="Customers" />} /><Route path="calendar" element={<CalendarPage />} /><Route path="payments" element={<PaymentsPage />} /><Route path="returns" element={<ReturnsPage />} /><Route path="reports" element={<Reports />} /><Route path="settings" element={<SettingsPage />} /><Route path="*" element={<Navigate to="/admin/dashboard" replace />} /></Route></Routes></Store.Provider>
}
const megaCategoryLinks = [['Electronics', ['Smartphones', 'Laptops', 'Headphones', 'Smart Watches', 'Accessories']], ['Home & Living', ['Furniture', 'Home Decor', 'Lighting', 'Kitchen Essentials', 'Storage & Organization']], ['Beauty & Care', ['Skincare', 'Haircare', 'Makeup', 'Personal Care', 'Fragrances']], ['Sports & Fitness', ['Fitness Equipment', 'Sportswear', 'Yoga Accessories', 'Outdoor Equipment']], ['Accessories', ['Watches', 'Sunglasses', 'Jewellery', 'Wallets', 'Fashion Accessories']], ['Fashion', ["Men's Clothing", "Women's Clothing", "Kids' Clothing", 'Footwear', 'Bags & Accessories']]];
const categoryPageLinks = megaCategoryLinks;
function Header() {
  const { cart, wish, user, authLoading, catalogCategories } = useStore();
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const [searchText, setSearchText] = useState(() => new URLSearchParams(routeLocation.search).get('q') || '');
  const [open, setOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  useEffect(() => {
    setSearchText(new URLSearchParams(routeLocation.search).get('q') || '');
    setOpen(false);
  }, [routeLocation.pathname, routeLocation.search]);

  useEffect(() => {
    const outside = event => {
      if (!event.target.closest('.category-nav')) setCategoriesOpen(false);
    };
    const escape = event => {
      if (event.key === 'Escape') setCategoriesOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  return (
    <header className="header">
      <div className="head-main wrap">
        <Link to="/" className="logo" aria-label="ShopNest home">
          <img src="/shopnest-logo.png" alt="ShopNest" className="shopnest-logo" />
        </Link>

        <nav className={`nav${open ? ' show' : ''}`} aria-label="Main navigation">
          <Link to="/" onClick={() => setOpen(false)}>Home</Link>
          <Link to="/shop" onClick={() => setOpen(false)}>Shop</Link>
          <div
            className={`category-nav${categoriesOpen ? ' is-open' : ''}`}
            onMouseEnter={() => {
              if (window.matchMedia('(hover:hover)').matches) setCategoriesOpen(true);
            }}
            onMouseLeave={() => {
              if (window.matchMedia('(hover:hover)').matches) setCategoriesOpen(false);
            }}
          >
            <Link to="/categories" aria-haspopup="true" aria-expanded={categoriesOpen} onClick={() => setOpen(false)}>
              Categories <ChevronDown size={12} />
            </Link>
            <button type="button" className="category-nav-toggle" aria-label="Toggle categories menu" onClick={() => setCategoriesOpen(value => !value)}>
              <ChevronDown size={13} />
            </button>
            <div className="category-mega" aria-hidden={!categoriesOpen}>
              {megaCategoryLinks.map(([name, children], index) => {
                const categoryData = catalogCategories.find(item => item.name?.trim().toLowerCase() === name.toLowerCase());
                const fallbackImage = seededCategories.find(([label]) => label === name)?.[1];
                const image = name === 'Fashion' ? categoryData?.image || fallbackImage : fallbackImage;
                const categoryRoute = categoryData?.name || name;
                const electronicsSearchTerms = { Smartphones: 'smartphone', Laptops: 'laptop', 'Smart Watches': 'smart' };
                return (
                  <section className="category-mega-column" key={name} style={{ '--menu-index': index }}>
                    <Link className="category-mega-image" to={`/categories/${encodeURIComponent(categoryRoute)}`} onClick={() => { setCategoriesOpen(false); setOpen(false); }}>
                      <img src={image} alt="" />
                    </Link>
                    <Link className="category-mega-heading" to={`/categories/${encodeURIComponent(categoryRoute)}`} onClick={() => { setCategoriesOpen(false); setOpen(false); }}>
                      <span>{name}</span><ArrowRight size={13} />
                    </Link>
                    {children.map(child => {
                      const destination = name === 'Fashion'
                        ? `/shop?category=${encodeURIComponent(categoryRoute)}&subcategory=${encodeURIComponent(child)}`
                        : `/shop?category=${encodeURIComponent(categoryRoute)}&q=${encodeURIComponent(name === 'Electronics' && electronicsSearchTerms[child] ? electronicsSearchTerms[child] : name === 'Electronics' && child === 'Accessories' ? '' : child.split(' ')[0].replace(/[\u2019']/g, ''))}`;
                      return <Link key={child} to={destination} onClick={() => { setCategoriesOpen(false); setOpen(false); }}>{child}</Link>;
                    })}
                  </section>
                );
              })}
            </div>
          </div>
          <Link to="/about" onClick={() => setOpen(false)}>About Us</Link>
          <Link to="/contact" onClick={() => setOpen(false)}>Contact</Link>
          <span className="mobile-only-nav">
            <Link to="/wishlist" onClick={() => setOpen(false)}>Wishlist ({wish.length})</Link>
            <Link to="/cart" onClick={() => setOpen(false)}>Cart ({cart.reduce((total, item) => total + item.qty, 0)})</Link>
            <Link to={authLoading ? '/account' : user ? '/account' : '/login'} onClick={() => setOpen(false)}>{user ? 'My Account' : 'Login'}</Link>
            {!authLoading && user?.role === 'admin' && <Link to="/admin/dashboard" onClick={() => setOpen(false)}>Admin</Link>}
          </span>
        </nav>

        <span className="header-divider" aria-hidden="true" />
        <form className="header-search" role="search" onSubmit={event => {
          event.preventDefault();
          const query = searchText.trim();
          navigate(query ? `/shop?q=${encodeURIComponent(query)}` : '/shop');
        }}>
          <input name="q" value={searchText} onChange={event => setSearchText(event.target.value)} placeholder="Search for products, brands and more..." aria-label="Search products" />
          <button type="submit" aria-label="Search"><Search size={20} /></button>
        </form>
        <span className="header-divider header-actions-divider" aria-hidden="true" />

        <div className="head-actions">
          <Link to="/wishlist" aria-label={`Wishlist, ${wish.length} items`}>
            <span className="header-action-icon"><Heart /></span><small>Wishlist</small><i>{wish.length}</i>
          </Link>
          <Link to={authLoading ? '/account' : user ? '/account' : '/login'} aria-label={user ? 'Account' : 'Login'}>
            <span className="header-action-icon"><User /></span><small>{user ? 'Account' : 'Login'}</small>
          </Link>
          <Link to="/cart" aria-label={`Cart, ${cart.reduce((total, item) => total + item.qty, 0)} items`}>
            <span className="header-action-icon"><ShoppingCart /></span><small>Cart</small><i>{cart.reduce((total, item) => total + item.qty, 0)}</i>
          </Link>
        </div>

        <button className="mobile-menu" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(value => !value)}>
          <Menu />
        </button>
      </div>
    </header>
  );
}
function WhatsAppChatButton() { return <a className="whatsapp-float" href={whatsappSupportUrl} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.52 3.48A11.87 11.87 0 0 0 12.05 0C5.45 0 .08 5.36.08 11.96c0 2.11.55 4.17 1.6 5.99L0 24l6.22-1.63a11.94 11.94 0 0 0 5.82 1.48h.01c6.6 0 11.96-5.37 11.96-11.97 0-3.2-1.25-6.21-3.49-8.4ZM12.05 21.8h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.69.97.98-3.6-.23-.37a9.9 9.9 0 0 1-1.52-5.25c0-5.46 4.45-9.9 9.91-9.9a9.83 9.83 0 0 1 7.01 2.9 9.83 9.83 0 0 1 2.9 7.01c0 5.46-4.45 9.91-9.95 9.91Zm5.44-7.42c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.66.15-.2.3-.76.97-.93 1.17-.17.2-.34.22-.64.07-.3-.15-1.26-.46-2.4-1.47-.89-.79-1.49-1.77-1.67-2.07-.18-.3-.02-.46.13-.61.13-.13.3-.34.45-.51.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.08-.15-.66-1.59-.91-2.18-.24-.57-.48-.49-.66-.5h-.56c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.5 1.69.64.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.29.18-1.42-.08-.13-.27-.2-.57-.35Z"/></svg><span>Chat with us</span></a>; }
function Footer() {
  return <footer className="footer"><div className="wrap footer-main"><div className="footer-brand"><Link className="brand" to="/"><ShoppingBag /><b>ShopNest</b></Link><p>Your one-stop store for fashion, electronics, home essentials and more. Shop online with confidence and great deals.</p><div className="social-links"><a className="social-facebook" href="#facebook" aria-label="Facebook"><Facebook size={14} strokeWidth={2.5} /></a><a className="social-instagram" href="#instagram" aria-label="Instagram"><Instagram size={14} strokeWidth={2.5} /></a><a className="social-youtube" href="#youtube" aria-label="YouTube"><Youtube size={14} strokeWidth={2.5} /></a><a className="social-whatsapp" href={whatsappSupportUrl} target="_blank" rel="noreferrer" aria-label="WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20.52 3.48A11.87 11.87 0 0 0 12.05 0C5.45 0 .08 5.36.08 11.96c0 2.11.55 4.17 1.6 5.99L0 24l6.22-1.63a11.94 11.94 0 0 0 5.82 1.48h.01c6.6 0 11.96-5.37 11.96-11.97 0-3.2-1.25-6.21-3.49-8.4ZM12.05 21.8h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.69.97.98-3.6-.23-.37a9.9 9.9 0 0 1-1.52-5.25c0-5.46 4.45-9.9 9.91-9.9a9.83 9.83 0 0 1 7.01 2.9 9.83 9.83 0 0 1 2.9 7.01c0 5.46-4.45 9.91-9.95 9.91Zm5.44-7.42c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.66.15-.2.3-.76.97-.93 1.17-.17.2-.34.22-.64.07-.3-.15-1.26-.46-2.4-1.47-.89-.79-1.49-1.77-1.67-2.07-.18-.3-.02-.46.13-.61.13-.13.3-.34.45-.51.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.08-.15-.66-1.59-.91-2.18-.24-.57-.48-.49-.66-.5h-.56c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.5 1.69.64.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.29.18-1.42-.08-.13-.27-.2-.57-.35Z"/></svg></a></div></div><div><b>Quick Links</b><Link to="/">Home</Link><Link to="/shop">Shop</Link><Link to="/categories">Categories</Link><Link to="/about">About Us</Link><Link to="/contact">Contact</Link></div><div><b>Customer Support</b><Link to="/contact">Help Center</Link><Link to="/orders">Track Order</Link><Link to="/contact">Returns & Refunds</Link><Link to="/shop">Shipping Info</Link><Link to="/contact">FAQs</Link></div>
    {/* <div><b>Policies</b><Link to="/about">Privacy Policy</Link><Link to="/about">Terms & Conditions</Link><Link to="/about">Return Policy</Link><Link to="/about">Cancellation Policy</Link></div> */}
    <div>
      <b>Policies</b>
      <Link to="/privacy-policy">Privacy Policy</Link>
      <Link to="/terms-and-conditions">Terms & Conditions</Link>
      <Link to="/return-policy">Return Policy</Link>
      <Link to="/cancellation-policy">Cancellation Policy</Link>
    </div>
    <div className="app-links"><b>Download Our App</b><a href="#google-play" className="store-badge">▶ <span><small>GET IT ON</small>Google Play</span></a><a href="#app-store" className="store-badge">● <span><small>Download on the</small>App Store</span></a></div></div><div className="copyright footer-bottom"><span>© 2026 ShopNest. All rights reserved.</span><div className="payment-marks"><b>VISA</b><b>●●</b><b>UPI</b><b>RuPay</b></div></div></footer>
}
function SiteLayout() {
  const location = useLocation();
  const { user, authLoading } = useStore();
  useEffect(() => {
    const main = document.querySelector('.site-page-motion');
    if (!main) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const alreadyAnimated = '.reveal,.category-reveal,.cart-reveal,.my-account-reveal,.wishlist-reveal,.about-reveal';
    const candidates = main.querySelectorAll('.hero,.service-strip,.section,.promo-grid,.best-review,.newsletter,.page > section,.page > .detail-grid,.page > .cart-layout,.page > .checkout-layout,.page > .policy-page,.category-card-grid > *, .category-collection,.product-grid .product-card,.wishlist-grid > *,.contact-benefit');
    const targets = [...candidates].filter(element => !element.matches(alreadyAnimated));
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    targets.forEach((element, index) => {
      element.classList.add('site-motion-reveal');
      if (element.matches('.product-card,.category-feature-card,.category-collection,.wishlist-card,.contact-benefit')) element.style.setProperty('--site-motion-index', Math.min(index % 8, 7));
    });
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-in-view'); observer.unobserve(entry.target); }
    }), { threshold: .08, rootMargin: '0px 0px -28px 0px' });
    targets.forEach(element => observer.observe(element));
    return () => { observer.disconnect(); targets.forEach(element => { element.classList.remove('site-motion-reveal', 'is-in-view'); element.style.removeProperty('--site-motion-index'); }); };
  }, [location.pathname]);
  if (authLoading && localStorage.getItem('sn-token')) return null;
  return <><Header /><main key={location.pathname} className="site-page-motion"><Outlet /></main><Footer /><WhatsAppChatButton /></>;
}
function AuthenticationLayout() {
  const location = useLocation();
  const loginPage = location.pathname === '/login';
  const registerPage = location.pathname === '/register';
  return <><main className={`sn-auth-screen${loginPage ? ' sn-auth-login-page' : ''}${registerPage ? ' sn-auth-register-page' : ''}`}>
    <div className="sn-auth-image" aria-hidden="true"><img src="/images/Warm%20Green%20Living%20Room%20Nook-2.png" alt="" /></div>
    <section className="sn-auth-panel">
      <div className="sn-auth-panel-inner">
        <Link className="sn-auth-brand" to="/" aria-label="ShopNest home"><img src="/shopnest-logo.png" alt="ShopNest" /></Link>
        <div className="sn-auth-content"><Outlet /></div>
      </div>
    </section>
  </main>{location.pathname !== '/admin/login' && <WhatsAppChatButton />}</>;
}
function CategoryPage() { const { name: routeName } = useParams(); const navigate = useNavigate(); const [apiCategories, setApiCategories] = useState([]); const [items, setItems] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [sort, setSort] = useState('popular'); const [maxPrice, setMaxPrice] = useState(5000); const [minRating, setMinRating] = useState(0); const [stockOnly, setStockOnly] = useState(false); useEffect(() => { let alive = true; Promise.all([api.get('/categories'), api.get('/products')]).then(([cr, pr]) => { if (!alive) return; setApiCategories(cr.data || []); const normalized = (pr.data || []).map(p => ({ id: String(p._id || p.id), name: p.name, category: typeof p.category === 'object' ? p.category?.name : p.category, price: Number(p.price || 0), oldPrice: Number(p.oldPrice || 0), rating: Number(p.rating || 0), reviews: Number(p.reviewCount || p.reviews || 0), image: p.images?.[0] || p.image || '', tag: p.oldPrice > p.price ? `${Math.round((1 - p.price / p.oldPrice) * 100)}% OFF` : '', stock: Number(p.stock || 0) })); setItems(normalized) }).catch(e => { if (alive) setError(e.response?.data?.message || 'We couldn’t load categories right now.') }).finally(() => { if (alive) setLoading(false) }); return () => { alive = false } }, []); useEffect(() => { const els = document.querySelectorAll('.category-reveal'); if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { els.forEach(x => x.classList.add('visible')); return } const observer = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); observer.unobserve(e.target) } }), { threshold: .1 }); els.forEach(x => observer.observe(x)); return () => observer.disconnect() }, [loading, routeName]); const categoryName = routeName ? decodeURIComponent(routeName) : ''; const allCategories = apiCategories.map(category => ({ name: category.name, image: category.image || seededCategories.find(([name]) => name.toLowerCase() === category.name.toLowerCase())?.[1] || '', description: category.description || `${category.name} products and everyday essentials.`, count: items.filter(p => p.category?.toLowerCase() === category.name.toLowerCase()).length })); const selected = allCategories.find(c => c.name.toLowerCase() === categoryName.toLowerCase()); const matching = items.filter(p => p.category?.toLowerCase() === categoryName.toLowerCase() && p.price <= maxPrice && p.rating >= minRating && (!stockOnly || p.stock > 0)); if (sort === 'price-low') matching.sort((a, b) => a.price - b.price); if (sort === 'price-high') matching.sort((a, b) => b.price - a.price); if (sort === 'rating') matching.sort((a, b) => b.rating - a.rating); const popular = [...items].sort((a, b) => b.rating - a.rating).slice(0, 6); return <div className="wrap page category-page">{routeName && <div className="breadcrumbs"><Link to="/">Home</Link> › <Link to="/categories">Categories</Link>{selected && <> › {selected.name}</>}</div>}{error && <div className="category-error" role="status">{error}</div>}{selected ? <><section className="category-detail-hero category-reveal"><img src={selected.image} alt="" /><div><span className="eyebrow">SHOP BY CATEGORY</span><h1>{selected.name}</h1><p>{selected.description}</p><span>{loading ? 'Loading products…' : `${matching.length} products`}</span></div></section><nav className="category-chips" aria-label="Subcategories">{categoryPageLinks.find(x => x[0] === selected.name)?.[1].map(s => <Link key={s} to={fashionSubcategoryUrl(selected.name, s)}>{s}</Link>)}</nav><div className="category-results-layout"><aside className="category-filters"><h3>Filter Products</h3><label>Maximum price <strong>{money(maxPrice)}</strong><input type="range" min="500" max="5000" step="100" value={maxPrice} onChange={e => setMaxPrice(Number(e.target.value))} /></label><label>Minimum rating<select value={minRating} onChange={e => setMinRating(Number(e.target.value))}><option value="0">Any rating</option><option value="3">3+ stars</option><option value="4">4+ stars</option><option value="4.5">4.5+ stars</option></select></label><label className="category-stock-filter"><input type="checkbox" checked={stockOnly} onChange={e => setStockOnly(e.target.checked)} /> In stock only</label></aside><section className="category-products"><div className="category-results-heading"><h2>{selected.name} Products <small>({loading ? '…' : matching.length})</small></h2><label>Sort by <select value={sort} onChange={e => setSort(e.target.value)}><option value="popular">Popular</option><option value="price-low">Price: Low to High</option><option value="price-high">Price: High to Low</option><option value="rating">Top Rated</option></select></label></div>{loading ? <p className="category-empty">Loading products…</p> : matching.length ? <div className="product-grid">{matching.map(p => <ProductCard key={p.id} p={p} />)}</div> : <div className="category-empty">No products currently match this category and filter selection.<button className="btn" onClick={() => { setMaxPrice(5000); setMinRating(0); setStockOnly(false) }}>Clear filters</button></div>}</section></div></> : <><section className="category-hero category-reveal" aria-label="Explore ShopNest collections">
  <img className="category-hero-art" src="/images/Warm%20Lifestyle%20Essentials%20Still%20Life.png" alt="A warm curated display of a laptop, smartphone, headphones, fashion accessories and plants" />
  <div className="category-hero-copy">
    <span className="category-hero-eyebrow">EXPLORE OUR COLLECTIONS<i aria-hidden="true" /></span>
    <h1>Explore All <em>Categories</em></h1>
    <p>Discover a wide range of products across fashion, electronics, home, lifestyle and more.</p>
    <a className="category-hero-cta" href="#shop-categories">Browse Categories <ArrowRight size={18} aria-hidden="true" /></a>
    <nav className="category-hero-tiles" aria-label="Featured categories">
      <Link className="category-hero-tile" to="/shop?category=Fashion"><Shirt aria-hidden="true" /><span>Fashion</span></Link>
      <Link className="category-hero-tile" to="/shop?category=Electronics"><Laptop aria-hidden="true" /><span>Electronics</span></Link>
      <Link className="category-hero-tile" to="/shop?category=Home%20%26%20Living"><HomeIcon aria-hidden="true" /><span>Home &amp; Living</span></Link>
      <Link className="category-hero-tile" to="/shop"><Leaf aria-hidden="true" /><span>Lifestyle</span></Link>
    </nav>
  </div>
</section><section className="category-section category-reveal" id="shop-categories"><div className="section-title"><h2>Shop by Category</h2></div>{loading ? <p className="category-empty">Loading categories…</p> : <div className="category-card-grid">{allCategories.map((c, i) => <Link className="category-feature-card category-reveal" style={{ '--category-index': i }} to={`/categories/${encodeURIComponent(c.name)}`} key={c.name}><div className="category-card-image"><img src={c.image} alt={c.name} /></div><div className="category-card-body"><h3>{c.name}</h3><p>{c.description}</p><small>{c.count} {c.count === 1 ? 'Product' : 'Products'}</small><b>View Collection <ArrowRight size={14} /></b></div></Link>)}</div>}</section><section className="category-section category-reveal"><div className="section-title"><h2>Featured Collections</h2></div><div className="category-collection-grid">{allCategories.slice(0, 4).map((c, i) => <Link className="category-collection" to={`/categories/${encodeURIComponent(c.name)}`} key={c.name} style={{ '--category-index': i }}><img src={c.image} alt="" /><span><b>{['Trending Fashion', 'Latest Electronics', 'Home Essentials', 'Beauty Favorites'][i]}</b><small>{c.description}</small><strong>Shop Collection <ArrowRight size={13} /></strong></span></Link>)}</div></section><section className="category-section category-reveal"><div className="section-title"><h2>Popular Products</h2><Link to="/shop">View All <ArrowRight size={14} /></Link></div>{loading ? <p className="category-empty">Loading products…</p> : popular.length ? <div className="product-grid category-popular-grid">{popular.map(p => <ProductCard key={p.id} p={p} />)}</div> : <p className="category-empty">No products to show yet.</p>}</section></>}</div> }
function AnimatedWords({ text, offset = 0 }) { const words = text.split(' '); return words.map((word, index) => <React.Fragment key={`${word}-${index}`}><span className="hero-heading-word" style={{ '--word-index': index + offset }}>{word}</span>{index < words.length - 1 ? ' ' : ''}</React.Fragment>) }
function ProductCard({ p }) { const { add, toggle, wish } = useStore(); return <article className="product-card motion-card"><div className="product-photo"><Link to={'/product/' + p.id}><img src={p.image} alt={p.name} /></Link><span className="sale">{p.tag || 'New'}</span><button className={'heart ' + (wish.some(x => x.id === p.id) ? 'active' : '')} onClick={() => toggle(p)}><Heart size={17} fill={wish.some(x => x.id === p.id) ? 'currentColor' : 'none'} /></button></div><div className="product-info"><Link to={'/product/' + p.id} className="product-name">{p.name}</Link><div className="rating"><Star size={13} fill="currentColor" /> {p.rating} <small>({p.reviews})</small></div><div className="prices"><b>{money(p.price)}</b>{p.oldPrice > p.price && <del>{money(p.oldPrice)}</del>}</div><button className="btn add-btn" onClick={() => add(p)}><ShoppingCart size={14} /> Add to Cart</button></div></article> }
function SectionTitle({ title, link = '/shop' }) { return <div className="section-title"><h2>{title}</h2><Link to={link}>View All <ArrowRight size={14} /></Link></div> }
function Home() {
  const { catalog, catalogCategories, catalogLoading, catalogError } = useStore(); const homeCategories = catalogCategories.map(category => { const known = seededCategories.find(item => item[0] === category.name); return [category.name, category.image || known?.[1] || ''] }); const slides = [{ eyebrow: 'New Collection', title: 'Discover Products', accent: "You’ll Love", copy: 'Shop the latest trends in fashion, electronics, home & more at the best prices.', image: '/images/Sunlit%20Green%20and%20Beige%20Living%20Room.png', cta: 'Shop Now' }, { eyebrow: 'STYLE FOR EVERY DAY', title: 'Find Your New', accent: 'Favourite Things', copy: 'Fresh finds, thoughtful essentials and little upgrades for everyday living.', image: '/images/Sunlit%20Lilies%20and%20Greenery%20Still%20Life.png', cta: 'Explore Collection' }, { eyebrow: 'SEASONAL PICKS', title: 'Make Room for', accent: 'Something New', copy: 'Discover the perfect pieces to refresh your home and bring new life to your space.', image: '/images/Warm%20Green%20Living%20Room%20Nook-2.png', cta: 'Discover Now' }]; const [slide, setSlide] = useState(0); useEffect(() => { const timer = setInterval(() => setSlide(v => (v + 1) % slides.length), 5500); return () => clearInterval(timer) }, []); useEffect(() => { const nodes = document.querySelectorAll('.reveal'); if (!('IntersectionObserver' in window)) { nodes.forEach(n => n.classList.add('is-visible')); return } const observer = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-visible'); observer.unobserve(e.target) } }), { threshold: .12 }); nodes.forEach(n => observer.observe(n)); return () => observer.disconnect() }, []); const best = [...catalog].sort((a, b) => Number(b.bestSeller) - Number(a.bestSeller) || b.rating - a.rating).slice(0, 4); return <><section className={`hero hero-slider wrap${slide === 0 ? ' new-collection' : slide === 1 ? ' style-everyday' : ' seasonal-picks'}`}>{<svg className="seasonal-leaf-decoration" viewBox="0 0 150 100" aria-hidden="true"><path d="M-8 82C30 62 61 37 105 2" fill="none" stroke="#7b9b53" strokeWidth="2"/><path d="M14 69C2 52 3 41 8 31c13 8 18 19 6 38M35 55C25 39 26 29 33 19c12 9 15 20 2 37M58 40C48 26 50 15 57 6c12 9 14 19 1 34M28 62C43 46 55 44 66 47c-8 14-19 20-38 15M52 45C68 29 80 28 90 32c-8 14-19 19-38 13M76 25C91 10 103 9 113 13c-7 14-18 19-37 12" fill="#abc581" opacity=".72"/></svg>}<div className="hero-copy"><span className="eyebrow">{slides[slide].eyebrow}</span><>{slide === 0 ? <h1 className="new-collection-title"><span>Discover</span><span>Products <em>You'll</em></span><span>Love</span></h1> : <h1><AnimatedWords text={slides[slide].title} /><br /><em><AnimatedWords text={slides[slide].accent} offset={3} /></em></h1>}</><p>{slides[slide].copy}</p><Link className="btn" to="/shop">{slides[slide].cta} <ArrowRight size={15} /></Link></div><div className="hero-image" key={slide}><img src={slides[slide].image} alt="ShopNest featured collection" />{slide === 0 && <div className="hero-product-label"><i /><span>Linen Sectional<br />Living Room Edit</span></div>}</div><button className="hero-arrow hero-prev" onClick={() => setSlide(v => (v + slides.length - 1) % slides.length)} aria-label="Previous slide">‹</button><button className="hero-arrow hero-next" onClick={() => setSlide(v => (v + 1) % slides.length)} aria-label="Next slide">›</button><div className="hero-dots">{slides.map((_, i) => <button aria-label={'Go to slide ' + (i + 1)} className={slide === i ? 'active' : ''} onClick={() => setSlide(i)} key={i} />)}</div></section><section className="wrap service-strip reveal"><div><Truck /><span><b>Free Delivery</b><small>On orders above ₹999</small></span></div><div><ShieldCheck /><span><b>Secure Payments</b><small>100% safe & secure</small></span></div><div><RotateCcw /><span><b>Easy Returns</b><small>7-day return policy</small></span></div><div><Phone /><span><b>24/7 Support</b><small>Always here to help</small></span></div></section><section className="wrap section reveal"><SectionTitle title="Shop by Category" /><div className="categories">{homeCategories.map(([n, img]) =>
    <Link
      to={`/shop?category=${encodeURIComponent(n)}`}
      className="category"
      key={n}
    >
      <img src={img} alt={n} />
      <b>{n}</b>
    </Link>
  )}</div></section><section className="section soft reveal"><div className="wrap"><SectionTitle title="Trending Products" /><div className="product-grid">{catalog.slice(0, 4).map(p => <ProductCard p={p} key={p.id} />)}</div></div></section><section className="wrap promo-grid reveal">
      <Link to="/shop?promo=offer" className="promo promo-green">    <div><span>Special Offer</span><h2>Up to 50% OFF</h2><p>On Selected Products</p><b>Shop Now <ArrowRight size={13} /></b></div><img src="https://images.unsplash.com/photo-1607082349566-187342175e2f?w=700" alt="Shopping bags" /></Link>
      <Link to="/shop?promo=new" className="promo promo-peach"><div><span>New Arrivals</span><h2>Fresh Picks for You</h2><p>Explore the Latest Collection</p><b>Shop Now <ArrowRight size={13} /></b></div><img src="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=700" alt="New arrivals" /></Link></section><section className="wrap section best-review reveal"><div><SectionTitle title="Best Sellers" /><div className="best-grid">{best.map(p => <Link to={'/product/' + p.id} className="best-item" key={p.id}><img src={p.image} alt={p.name} /><b>{p.name}</b><span className="rating"><Star size={12} fill="currentColor" /> {p.rating} <small>({p.reviews})</small></span><strong>{money(p.price)}</strong></Link>)}</div></div><Testimonial /></section><WhyChooseShopNest /><FeaturedBrands /><section className="wrap newsletter newsletter-modern reveal"><Mail /><div><span className="eyebrow">STAY IN THE LOOP</span><h2>Subscribe to Our Newsletter</h2><p>Get the latest updates, offers and exclusive deals.</p></div><form onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; const email = form.email.value.trim(); try { await api.post('/newsletter', { email }); toast.success('Thanks for subscribing!'); form.reset(); } catch (err) { toast.error(err.response?.data?.message || 'Unable to subscribe right now.'); } }}><input name="email" type="email" required placeholder="Enter your email address" /><button className="btn">Subscribe</button></form></section></>
}
function Testimonial() { const reviews = [{ quote: 'Great quality products, fast delivery and excellent customer support. Highly recommended!', name: 'Priya Sharma', initial: 'P' }, { quote: 'A smooth shopping experience with lovely products and prices. I will definitely order again!', name: 'Rahul Verma', initial: 'R' }, { quote: 'Beautiful collection, quick delivery and everything arrived just as expected. Loved it!', name: 'Anjali Kumar', initial: 'A' }]; const [index, setIndex] = useState(0); useEffect(() => { const t = setInterval(() => setIndex(v => (v + 1) % reviews.length), 6500); return () => clearInterval(t) }, []); return <div className="testimonial"><h2>What Our Customers Say</h2><div className="quote-card"><span className="quote-mark">“</span><p>{reviews[index].quote}</p><div className="review-person"><span>{reviews[index].initial}</span><div><b>{reviews[index].name}</b><small>★★★★★</small></div></div><div className="review-controls"><button onClick={() => setIndex(v => (v + reviews.length - 1) % reviews.length)}>‹</button><button onClick={() => setIndex(v => (v + 1) % reviews.length)}>›</button></div></div></div> }
function WhyChooseShopNest() {
  const features = [
    { icon: BadgeCheck, title: 'Quality Products', copy: <>Carefully selected products<br />that meet our quality standards</> },
    { icon: ShieldCheck, title: 'Secure Shopping', copy: <>Safe and secure shopping<br />with trusted payment options</> },
    { icon: Truck, title: 'Fast & Reliable Delivery', copy: <>Reliable delivery to bring your<br />favourite products to your doorstep</> },
    { icon: Headset, title: 'Customer Support', copy: <>We're here to help whenever<br />you need assistance</> },
  ];
  return <section className="wrap section why-choose-section reveal"><Leaf className="why-leaf why-leaf-left" aria-hidden="true" /><Leaf className="why-leaf why-leaf-right" aria-hidden="true" /><header className="why-heading"><span className="eyebrow">THE SHOPNEST PROMISE</span><h2>Why Choose ShopNest?</h2><p>More than shopping – an experience you can trust.</p></header><div className="why-feature-grid">{features.map(({ icon: Icon, title, copy }, index) => <article className="why-feature-card" key={title} style={{ '--why-index': index }}><span className="why-feature-icon"><Icon aria-hidden="true" /></span><h3>{title}</h3><p>{copy}</p></article>)}</div></section>;
}
function FeaturedBrands() {
  const trackRef = useRef(null);
  const brands = [{ name: 'Nike', className: 'nike' }, { name: 'SAMSUNG', className: 'samsung' }, { name: 'boAt', className: 'boat' }, { name: 'PUMA', className: 'puma' }, { name: 'LG', className: 'lg' }, { name: 'FASTRACK', className: 'fastrack' }];
  return <section className="wrap featured-brands-section reveal"><div className="featured-brands-intro"><span className="eyebrow">CURATED FOR YOU</span><h2>Featured Brands</h2><p>Shop from top trusted brands at the best prices.</p></div><div className="featured-brands-content"><div className="featured-brands-track" ref={trackRef} aria-label="Featured brands">{brands.map(brand => <div className="featured-brand-logo" key={brand.name}><span className={`brand-wordmark ${brand.className}`}>{brand.name}</span></div>)}</div><button type="button" className="featured-brands-next" aria-label="Browse more brands" onClick={() => trackRef.current?.scrollBy({ left: 220, behavior: 'smooth' })}><ChevronRight size={17} /></button><Link className="featured-brands-link" to="/shop">View All Brands <ArrowRight size={14} /></Link></div></section>;
}

// function Shop()
// {
// const routeLocation = useLocation();

// const [cat, setCat] = useState(() => {
//   return new URLSearchParams(routeLocation.search).get('category') || 'All';
// });

// useEffect(() => {
//   const selectedCategory = new URLSearchParams(routeLocation.search).get('category');

//   const validCategories = ['All', ...categories.map(x => x[0])];

//   setCat(validCategories.includes(selectedCategory) ? selectedCategory : 'All');
// }, [routeLocation.search]);
//     const[sort,setSort]=useState('Popular');
//     const[query,setQuery]=useState(new URLSearchParams(location.search).get('q')||'');const list=useMemo(()=>{let a=products.filter(p=>(cat==='All'||p.category===cat)&&p.name.toLowerCase().includes(query.toLowerCase()));if(sort==='Price: Low to High')a.sort((x,y)=>x.price-y.price);if(sort==='Price: High to Low')a.sort((x,y)=>y.price-x.price);if(sort==='Top Rated')a.sort((x,y)=>y.rating-x.rating);return a},[cat,sort,query]);return <div className="wrap page"><div className="breadcrumbs">Home › Shop</div><div className="shop-layout"><aside className="filters"><h3>Categories</h3>{['All',...categories.map(x=>x[0])].map(c=><label className="check" key={c}><input type="radio" checked={cat===c} onChange={()=>setCat(c)}/>{c}<small>{c==='All'?products.length:products.filter(p=>p.category===c).length}</small></label>)}<hr/><h3>Price Range</h3><input type="range" min="500" max="5000" className="range"/><small>₹500 — ₹5,000</small><hr/><h3>Ratings</h3>{[5,4,3,2].map(n=><label className="check" key={n}><input type="checkbox"/><span className="stars">★★★★★</span><small>{n}+</small></label>)}</aside><section><div className="shop-heading"><div>
// <h2>{cat === 'All' ? 'All Products' : cat} <small>({list.length})</small></h2>      
//   <p>Find something you'll love</p></div><select value={sort} onChange={e=>setSort(e.target.value)}><option>Popular</option><option>Price: Low to High</option><option>Price: High to Low</option><option>Top Rated</option></select></div><div className="product-grid">{list.map(p=><ProductCard p={p} key={p.id}/>)}</div>{!list.length&&<p>No products found. Try another search.</p>}</section></div></div>}

function Shop() {
  const routeLocation = useLocation();
  const { catalog, catalogCategories, catalogLoading, catalogError } = useStore();

  const params = new URLSearchParams(routeLocation.search);
  const promo = params.get('promo');

  const [cat, setCat] = useState(() => {
    return params.get('category') || 'All';
  });

  const [sort, setSort] = useState('Popular');

  const [query, setQuery] = useState(() => {
    return params.get('q') || '';
  });

  const catalogMaxPrice = useMemo(() => {
    const highest = Math.max(5000, ...catalog.map(p => Number(p.price || 0)));
    return Math.ceil(highest / 500) * 500;
  }, [catalog]);

  const [priceMax, setPriceMax] = useState(null);
  const [selectedRatings, setSelectedRatings] = useState([]);
  const effectivePriceMax = priceMax === null ? catalogMaxPrice : priceMax;
  const legacyFashionSubcategory = normalizeSubcategoryKey(cat) === 'fashion'
    ? canonicalFashionSubcategory(query)
    : '';
  const activeFashionSubcategory = canonicalFashionSubcategory(params.get('subcategory')) || legacyFashionSubcategory;
  const activeSearchQuery = legacyFashionSubcategory ? '' : query;

  const toggleRatingFilter = (rating) => {
    setSelectedRatings(prev =>
      prev.includes(rating) ? prev.filter(r => r !== rating) : [...prev, rating]
    );
  };

  useEffect(() => {
    const searchParams = new URLSearchParams(routeLocation.search);
    const selectedCategory = searchParams.get('category');

    const validCategories = ['All', ...catalogCategories.map(category => category.name)];

    setCat(
      validCategories.includes(selectedCategory)
        ? selectedCategory
        : 'All'
    );

    setQuery(searchParams.get('q') || '');
  }, [routeLocation.search, catalogCategories]);

  const list = useMemo(() => {
    const minRating = selectedRatings.length ? Math.min(...selectedRatings) : 0;
    let a = catalog.filter(p => {
      const matchesCategory =
        cat === 'All' || p.category === cat;

      const searchText = normalizeSearchText(`${p.name} ${p.description || ''} ${p.searchTerms || ''}`);
      const normalizedQuery = normalizeSearchText(activeSearchQuery);
      const matchesSubcategory = !activeFashionSubcategory || canonicalFashionSubcategory(p.subcategory || inferFashionSubcategory(p)) === activeFashionSubcategory;
      const smartWatchShortcut =
        cat === 'Electronics' && query.trim().toLowerCase() === 'smart';
      const electronicsAccessoriesShortcut =
        cat === 'Electronics' && query.trim().toLowerCase() === 'accessories';
      const matchesSearch = electronicsAccessoriesShortcut
        ? true
        : smartWatchShortcut
          ? p.image?.startsWith('/smartwatches/')
          : !normalizedQuery || searchText.includes(normalizedQuery);

      const matchesPromo =
        promo === 'offer'
          ? Number(p.oldPrice) > Number(p.price)
          : promo === 'new'
            ? p.isNew === true
            : true;

      const matchesPrice = Number(p.price) <= effectivePriceMax;
      const matchesRating = Number(p.rating || 0) >= minRating;

      return matchesCategory && matchesSubcategory && matchesSearch && matchesPromo && matchesPrice && matchesRating;
    });

    if (sort === 'Price: Low to High') {
      a.sort((x, y) => x.price - y.price);
    }

    if (sort === 'Price: High to Low') {
      a.sort((x, y) => y.price - x.price);
    }

    if (sort === 'Top Rated') {
      a.sort((x, y) => y.rating - x.rating);
    }

    return a;
  }, [catalog, cat, sort, activeSearchQuery, activeFashionSubcategory, promo, effectivePriceMax, selectedRatings]);

  const heading =
    promo === 'offer'
      ? 'Special Offers'
      : promo === 'new'
        ? 'New Arrivals'
        : cat === 'All'
          ? 'All Products'
          : cat;

  const subtitle =
    promo === 'offer'
      ? 'Explore products at special discounted prices'
      : promo === 'new'
        ? 'Discover our latest product collection'
        : "Find something you'll love";

  return (
    <div className="wrap page">
      <div className="shop-page-banner">
        <div className="shop-banner-content">
          <h1 className="shop-banner-title">
            <span>Shop</span>{" "}<strong>All Products</strong>
          </h1>

          <p className="shop-banner-description">
            Explore a wide range of premium gadgets – smartphones, laptops, headphones, smartwatches and more.
          </p>
          <button className="shop-banner-cta" type="button" onClick={() => document.querySelector('.shop-layout')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            Browse All Products <ArrowRight size={19} aria-hidden="true" />
          </button>
        </div>

        <img
          src="/images/Warm%20Lifestyle%20Essentials%20Still%20Life.png"
          alt="Laptop, smartphone, wireless headphones and a green plant arranged on warm cream display platforms"
          className="shop-banner-image"
        />
      </div>

      <div className="shop-layout">
        <aside className="filters">
          <h3>Categories</h3>

          {['All', ...catalogCategories.map(category => category.name)].map(c => (
            <label className="check" key={c}>
              <input
                type="radio"
                checked={cat === c}
                onChange={() => setCat(c)}
              />
              {c}
              <small>
                {c === 'All'
                  ? catalog.length
                  : catalog.filter(p => p.category === c).length}
              </small>
            </label>
          ))}

          <hr />

          <h3>Price Range</h3>
          <input
            type="range"
            min="500"
            max={catalogMaxPrice}
            step="100"
            value={effectivePriceMax}
            onChange={e => setPriceMax(Number(e.target.value))}
            className="range"
          />
          <small>Up to {money(effectivePriceMax)}</small>

          <hr />

          <h3>Ratings</h3>

          {[5, 4, 3, 2].map(n => (
            <label className="check" key={n}>
              <input
                type="checkbox"
                checked={selectedRatings.includes(n)}
                onChange={() => toggleRatingFilter(n)}
              />
              <span className="stars">{'★'.repeat(n)}{'☆'.repeat(5 - n)}</span>
              <small>{n}+</small>
            </label>
          ))}
        </aside>

        <section>
          <div className="shop-heading">
            <div>
              <h2>
                {heading} <small>({list.length})</small>
              </h2>
              <p>{subtitle}</p>
            </div>

            <select
              value={sort}
              onChange={e => setSort(e.target.value)}
            >
              <option>Popular</option>
              <option>Price: Low to High</option>
              <option>Price: High to Low</option>
              <option>Top Rated</option>
            </select>
          </div>

          <div className="product-grid">
            {list.map(p => (
              <ProductCard p={p} key={p.id} />
            ))}
          </div>

          {!list.length && (
            <div style={{ padding: '20px 0' }}>
              <p>{catalogLoading ? 'Loading products…' : catalogError || 'No products found. Try another search or filter.'}</p>
              {!catalogLoading && (
                <button
                  type="button"
                  className="btn btn-light"
                  onClick={() => {
                    setCat('All');
                    setQuery('');
                    setPriceMax(null);
                    setSelectedRatings([]);
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Product() {
  const { id } = useParams();
  const { catalog, catalogLoading, catalogError, add, toggle, wish } = useStore();
  const catalogMatch = catalog.find(item => item.id === id);
  const [remoteProduct, setRemoteProduct] = useState(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState('description');
  useEffect(() => {
    setQty(1);
    setActiveTab('description');
    let active = true;
    if (!catalogMatch && id) {
      setLoadingRemote(true);
      api.get(`/products/${id}`).then(res => { if (active) setRemoteProduct(normalizeProduct(res.data)) }).catch(() => { if (active) setRemoteProduct(null) }).finally(() => { if (active) setLoadingRemote(false) });
    } else {
      setRemoteProduct(null);
    }
    return () => { active = false };
  }, [id, catalogMatch]);
  const p = catalogMatch || remoteProduct;
  const inWish = p ? wish.some(x => String(x.id || x._id) === String(p.id)) : false;
  if ((catalogLoading || loadingRemote) && !p) return <div className="wrap page"><p>Loading product…</p></div>;
  if (!p) return <div className="wrap page"><div className="empty"><Package size={40} /><h2>Product unavailable</h2><p>{catalogError || 'This product may have been removed from the catalog.'}</p><Link className="btn" to="/shop">Browse Products</Link></div></div>;
  const related = catalog.filter(item => item.id !== p.id && item.category === p.category);
  const suggestions = (related.length >= 4 ? related : [...related, ...catalog.filter(item => item.id !== p.id && item.category !== p.category)]).slice(0, 4);
  return <div className="wrap page"><div className="breadcrumbs"><Link to="/">Home</Link> › <Link to="/shop">Shop</Link> › <Link to={`/categories/${encodeURIComponent(p.category)}`}>{p.category}</Link> › {p.name}</div><div className="detail-grid"><div className="detail-photo"><img src={p.image} alt={p.name} /></div><div className="detail-copy"><span className="eyebrow">{p.category || 'SHOPNEST'} PRODUCT</span><h1>{p.name}</h1><div className="rating"><Star fill="currentColor" /> {p.rating} <small>({p.reviews} reviews)</small></div><h2>{money(p.price)} {p.oldPrice > p.price && <del>{money(p.oldPrice)}</del>}</h2><p>{p.description || 'Made with care and selected for everyday use.'}</p><p className="stock"><Check size={16} /> {p.stock > 0 ? `${p.stock} in stock · Ready to ship` : 'Currently out of stock'}</p><div className="quantity"><button type="button" disabled={qty <= 1} onClick={() => setQty(Math.max(1, qty - 1))}><Minus /></button>{qty}<button type="button" disabled={qty >= p.stock} onClick={() => setQty(Math.min(Math.max(1, p.stock), qty + 1))}><Plus /></button></div><div className="detail-actions"><button type="button" className="btn" disabled={!p.stock} onClick={() => add(p, qty)}><ShoppingCart /> Add to Cart</button><button type="button" className="btn btn-light" onClick={() => toggle(p)}><Heart fill={inWish ? 'currentColor' : 'none'} /> {inWish ? 'In Wishlist' : 'Wishlist'}</button></div><div className="benefits"><span><Truck /> Free Delivery</span><span><RotateCcw /> Easy Returns</span><span><ShieldCheck /> Secure Payment</span></div></div></div><div className="tabs"><button type="button" className={activeTab === 'description' ? 'selected' : ''} onClick={() => setActiveTab('description')}>Description</button><button type="button" className={activeTab === 'specs' ? 'selected' : ''} onClick={() => setActiveTab('specs')}>Specifications</button><button type="button" className={activeTab === 'reviews' ? 'selected' : ''} onClick={() => setActiveTab('reviews')}>Reviews ({p.reviews})</button></div>{activeTab === 'description' && <p>{p.description || 'Made with care and selected for quality, comfort and everyday usefulness.'}</p>}{activeTab === 'specs' && <div style={{ color: 'var(--muted)', lineHeight: 1.8 }}><p><b>Category:</b> {p.category || 'General'}</p><p><b>Availability:</b> {p.stock > 0 ? `In Stock (${p.stock} units)` : 'Out of Stock'}</p>{p.sizes?.length > 0 && <p><b>Available Sizes:</b> {p.sizes.join(', ')}</p>}<p><b>Shipping:</b> Free delivery on orders above ₹999</p></div>}{activeTab === 'reviews' && <p style={{ color: 'var(--muted)', lineHeight: 1.7 }}>Rated <b>{p.rating} / 5</b> across <b>{p.reviews}</b> verified customer reviews.</p>}<SectionTitle title="You may also like" /><div className="product-grid">{suggestions.map(item => <ProductCard p={item} key={item.id} />)}</div></div>;
}
// function Cart(){const{cart,setCart}=useStore();const subtotal=cart.reduce((a,p)=>a+p.price*p.qty,0);const shipping=subtotal>0?0:0;return <div className="wrap page"><h2>Shopping Cart <small>({cart.reduce((a,p)=>a+p.qty,0)} items)</small></h2>{!cart.length?<div className="empty"><ShoppingCart size={42}/><h3>Your cart is waiting</h3><p>Explore our collection and find something you'll love.</p><Link className="btn" to="/shop">Continue Shopping</Link></div>:<div className="cart-layout"><div className="cart-list">{cart.map(p=><div className="cart-row" key={p.id}><img src={p.image}/><div className="cart-desc"><b>{p.name}</b><small>{p.category}</small><strong>{money(p.price)}</strong></div><div className="quantity"><button onClick={()=>setCart(c=>c.map(x=>x.id===p.id?{...x,qty:Math.max(1,x.qty-1)}:x))}><Minus/></button>{p.qty}<button onClick={()=>setCart(c=>c.map(x=>x.id===p.id?{...x,qty:x.qty+1}:x))}><Plus/></button></div><b>{money(p.price*p.qty)}</b>
// <button
//   className="icon-btn"
//   onClick={() => {
//     setCart(c => c.filter(x => x.id !== p.id));
//     toast.success('Removed from cart');
//   }}
// >
//   <Trash2/>
// </button>    </div>)}<Link to="/shop" className="text-link">← Continue Shopping</Link></div><OrderSummary subtotal={subtotal} shipping={shipping}/></div>}</div>}
function Cart() {
  const {
    cart,
    setCart,
    catalog,
    user,
    setUser,
    authLoading,
    add
  } = useStore();
  const [checkingCheckout, setCheckingCheckout] = useState(false);

  const [showLogin, setShowLogin] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  // Open existing login popup for direct guest checkout attempts
  useEffect(() => {
    const params = new URLSearchParams(location.search);

    if (
      !authLoading &&
      params.get("checkoutLogin") === "1" &&
      !user
    ) {
      setShowLogin(true);
    }
  }, [authLoading, user, location.search]);

  useEffect(() => {
    const page = document.querySelector('.cart-premium-page');
    if (!page) return;
    const elements = page.querySelectorAll('.cart-reveal');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      elements.forEach(element => element.classList.add('is-visible'));
      return;
    }
    page.classList.add('cart-motion-ready');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
    }), { threshold: .08, rootMargin: '0px 0px -4% 0px' });
    elements.forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [cart.length]);

  // Check authentication before proceeding
  // Check authentication before proceeding
  const handleProceed = async () => {
    const token = localStorage.getItem("sn-token");

    // User is not logged in
    if (!token) {
      setShowLogin(true);
      return;
    }

    // User is already logged in: navigate immediately
    if (user) {
      navigate("/checkout");
      return;
    }

    // Token exists, but user information is not loaded
    try {
      setCheckingCheckout(true);

      const response = await api.get("/auth/me");
      const verifiedUser = response.data.user || response.data;

      if (!verifiedUser) {
        throw new Error("Unable to verify your account.");
      }

      setUser(verifiedUser);
      navigate("/checkout");

    } catch (error) {
      console.error("Checkout error:", error);
      toast.error(
        error.response?.data?.message ||
        "Unable to verify login. Please log in again."
      );
      setShowLogin(true);
    } finally {
      setCheckingCheckout(false);
    }
  };
  const subtotal = cart.reduce(
    (a, p) => a + p.price * p.qty,
    0
  );

  const shipping = subtotal >= 999 || subtotal === 0 ? 0 : 99;
  const itemCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const recommendations = catalog.filter(product => !cart.some(item => String(item.id) === String(product.id))).slice(0, 3);

  return (
    <div className="wrap page cart-premium-page">
      <section className="cart-hero cart-reveal">
        <img className="cart-hero-art" src="/shop-banner-visual.png" alt="ShopNest shopping bags and a green plant" />
        <div className="cart-hero-wash" />
        <div className="cart-hero-inner"><span className="cart-hero-icon"><ShoppingCart /></span><div className="cart-hero-copy"><h1>Your Shopping Cart</h1><p>Review your selected items and proceed to checkout</p></div></div>
      </section>
      {!cart.length ? (
        <div className="empty cart-empty cart-reveal"><ShoppingCart size={42} /><h3>Your cart is waiting</h3><p>Explore our collection and find something you&apos;ll love.</p><Link className="btn" to="/shop">Continue Shopping</Link></div>
      ) : (
        <div className="cart-layout">
          <div className="cart-main-column">
            <section className="cart-list cart-items-panel cart-reveal">
              <div className="cart-items-heading"><h2>Cart Items ({itemCount})</h2><button type="button" className="cart-clear-button" onClick={() => { setCart([]); toast.success('Cart cleared') }}><Trash2 size={17} /> Clear Cart</button></div>
              {cart.map((p, index) => {
                const discount = p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
                return <article className="cart-row cart-reveal" key={p.id} style={{ '--cart-row-index': Math.min(index, 6) }}>
                  <img src={p.image} alt={p.name} />
                  <div className="cart-desc"><b>{p.name}</b><small>{[p.category, p.color, p.size].filter(Boolean).join(' · ')}</small><span className={'cart-delivery-note ' + (subtotal >= 999 ? 'eligible' : '')}><Truck size={14} />{subtotal >= 999 ? 'Eligible for Free Delivery' : 'Free delivery on orders over ₹999'}</span></div>
                  <div className="quantity cart-quantity"><button type="button" aria-label={'Decrease ' + p.name + ' quantity'} onClick={() => setCart(current => current.map(item => item.id === p.id ? { ...item, qty: Math.max(1, item.qty - 1) } : item))}><Minus /></button><span>{p.qty}</span><button type="button" aria-label={'Increase ' + p.name + ' quantity'} disabled={p.stock > 0 && p.qty >= p.stock} onClick={() => setCart(current => current.map(item => item.id === p.id ? { ...item, qty: p.stock > 0 ? Math.min(p.stock, item.qty + 1) : item.qty + 1 } : item))}><Plus /></button></div>
                  <div className="cart-price-column"><strong>{money(p.price)}</strong><div>{p.oldPrice > p.price && <><del>{money(p.oldPrice)}</del><span>{discount}% OFF</span></>}</div></div>
                  <button type="button" className="icon-btn cart-remove-button" aria-label={'Remove ' + p.name + ' from cart'} onClick={() => { setCart(current => current.filter(item => item.id !== p.id)); toast.success('Removed from cart') }}><Trash2 /></button>
                </article>;
              })}
            </section>
            <section className="cart-recommendations cart-reveal"><div className="cart-recommendation-heading"><h2>You May Also Like</h2><Link to="/shop">View More <ArrowRight size={15} /></Link></div><div className="cart-recommendation-grid">{recommendations.map(product => <article className="cart-recommendation-card" key={product.id}><Link className="cart-recommendation-image" to={'/product/' + product.id}><img src={product.image} alt={product.name} /></Link><div className="cart-recommendation-info"><Link to={'/product/' + product.id}><b>{product.name}</b></Link><span><Star size={13} fill="currentColor" />{product.rating} <small>({product.reviews})</small></span><strong>{money(product.price)}</strong></div><button type="button" aria-label={'Add ' + product.name + ' to cart'} onClick={() => add(product)}><ShoppingCart size={18} /></button></article>)}</div></section>
          </div>
          <OrderSummary subtotal={subtotal} shipping={shipping} itemCount={itemCount} onProceed={handleProceed} checkingCheckout={checkingCheckout} />
        </div>
      )}
      <section className="cart-benefits wrap service-strip cart-reveal"><div><Truck /><span><b>Free Delivery</b><small>On orders above ₹999</small></span></div><div><ShieldCheck /><span><b>Secure Payments</b><small>100% safe &amp; secure</small></span></div><div><RotateCcw /><span><b>Easy Returns</b><small>7-day return policy</small></span></div><div><Phone /><span><b>24/7 Support</b><small>Always here to help</small></span></div></section>

      {showLogin && (
        <CheckoutLoginModal
          onClose={() => setShowLogin(false)}
        />
      )}    </div>
  );
}
// function OrderSummary({subtotal}){return <aside className="summary"><h3>Order Summary</h3><div><span>Subtotal</span><b>{money(subtotal)}</b></div><div><span>Discount</span><b className="green">- {money(0)}</b></div><div><span>Delivery</span><b>Free</b></div><hr/><div className="total"><b>Total</b><b>{money(subtotal)}</b></div><Link className="btn full" to="/checkout">Proceed to Checkout <ArrowRight/></Link><small>Taxes included where applicable</small></aside>}

// function OrderSummary({ subtotal, shipping = 0 }) {
//   const total = subtotal + shipping;

//   return (
//     <aside className="summary">
//       <h3>Order Summary</h3>

//       <div>
//         <span>Subtotal</span>
//         <b>{money(subtotal)}</b>
//       </div>

//       <div>
//         <span>Discount</span>
//         <b className="green">- {money(0)}</b>
//       </div>

//       <div>
//         <span>Delivery</span>
//         <b>{shipping === 0 ? 'Free' : money(shipping)}</b>
//       </div>

//       <hr />

//       <div className="total">
//         <b>Total</b>
//         <b>{money(total)}</b>
//       </div>

//       <Link className="btn full" to="/checkout">
//         Proceed to Checkout <ArrowRight />
//       </Link>

//       <small>Taxes included where applicable</small>
//     </aside>
//   );
// }
function OrderSummary({ subtotal, shipping = 0, itemCount = 0, onProceed, checkingCheckout }) {
  const total = subtotal + shipping;
  return (
    <aside className="summary cart-summary cart-reveal">
      <h2>Order Summary</h2>
      <div className="cart-summary-row"><span>Subtotal ({itemCount} items)</span><b>{money(subtotal)}</b></div>
      <div className="cart-summary-row"><span>Shipping</span><b className="green">{shipping ? money(shipping) : 'Free'}</b></div>
      <div className="cart-summary-row"><span>Discount</span><b className="green">− {money(0)}</b></div>
      <hr />
      <div className="cart-total-row"><b>Total Amount</b><strong>{money(total)}</strong></div>

      {onProceed && (
        <button
          type="button"
          className="btn full cart-checkout-button"
          onClick={onProceed}
          disabled={checkingCheckout}
        >
          {!checkingCheckout && <LockKeyhole size={17} />}{checkingCheckout ? "Checking..." : "Proceed to Checkout"}{!checkingCheckout && <ArrowRight size={17} />}
        </button>
      )}
      <div className="cart-or-divider"><span />or<span /></div>
      <Link to="/shop" className="cart-continue-button"><ArrowLeft size={17} /> Continue Shopping</Link>
      <small className="cart-summary-note">Taxes included where applicable</small>
    </aside>
  );
}
function CheckoutLoginModal({ onClose }) {
  const { setUser } = useStore();
  const navigate = useNavigate();

  const [mode, setMode] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleEscape);
    document.body.style.overflow = "hidden";
    document.body.classList.add("checkout-login-open");

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "";
      document.body.classList.remove("checkout-login-open");
    };
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (loading) return;

    const form = e.currentTarget;
    const emailField = form.elements.namedItem(mode === "register" ? "email" : "checkoutLoginEmail");
    const passwordField = form.elements.namedItem(mode === "register" ? "password" : "checkoutLoginPassword");
    const email = emailField.value.trim().toLowerCase();
    const password = passwordField.value;

    if (!email || !password) {
      toast.error("Please enter your email and password.");
      return;
    }

    if (mode === "register") {
      const name = form.fullName.value.trim();
      const confirmPassword = form.confirmPassword.value;
      if (!name) {
        toast.error("Please enter your full name.");
        return;
      }
      if (password.length < 6) {
        toast.error("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        toast.error("Passwords do not match.");
        return;
      }
    }

    try {
      setLoading(true);

      const endpoint = mode === "register" ? "/auth/register" : "/auth/login";
      const payload =
        mode === "register"
          ? { name: form.fullName.value.trim(), email, password }
          : { email, password };

      const response = await api.post(endpoint, payload);
      const data = response?.data;
      const token = data?.token;
      const user = data?.user;
      const tokenParts = typeof token === 'string' ? token.split('.') : [];
      const validToken = tokenParts.length === 3 && tokenParts.every(part => part.length > 0);
      const userId = user?.id || user?._id;

      if (response.status < 200 || response.status >= 300 || data?.success === false) {
        throw new Error(data?.message || 'Authentication was not successful. Please try again.');
      }
      if (!validToken) {
        throw new Error(mode === 'register'
          ? 'Your account may have been created, but the server did not return a valid sign-in token. Please try logging in.'
          : 'The server did not return a valid sign-in token. Please try again.');
      }
      if (!user || !userId || typeof user.name !== 'string' || !user.name.trim() || typeof user.email !== 'string' || !user.email.trim() || !['user', 'admin'].includes(user.role) || user.isActive === false) {
        throw new Error(mode === 'register'
          ? 'Your account may have been created, but the server returned incomplete customer details. Please try logging in.'
          : 'The server returned incomplete account details. Please try again.');
      }
      if (mode === 'register' && user.role !== 'user') {
        throw new Error('Registration did not return a customer account. Please contact support.');
      }

      localStorage.setItem("sn-token", token);
      localStorage.setItem("sn-user", JSON.stringify(user));
      setUser(user);

      toast.success(mode === "register" ? "Account created!" : "Login successful!");
      onClose();
      navigate(user.role === "admin" ? "/admin/dashboard" : "/checkout", { replace: true });
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        (!error.response && error.code === 'ERR_NETWORK'
          ? 'Unable to reach the ShopNest server. Check your connection and try again.'
          : error.message) ||
        (mode === "register" ? "Registration failed." : "Invalid email or password.")
      );
    } finally {
      setLoading(false);
    }
  };
  return createPortal((
    <div
      className="checkout-login-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="checkout-login-popup"
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-login-title"
      >
        <button
          type="button"
          className="checkout-login-close"
          onClick={onClose}
          aria-label="Close login popup"
        >
          <X size={20} />
        </button>

        <header className="checkout-login-header">
          <div className="checkout-login-brand">
            <span className="checkout-login-brand-icon"><ShoppingBag size={19} /></span>
            <span>ShopNest</span>
          </div>
          <h2 id="checkout-login-title">Welcome to ShopNest</h2>
          <p className="checkout-login-subtitle">Sign in or create an account to continue your purchase.</p>
        </header>

        <div className="checkout-login-body">
          <div className="checkout-login-tabs" role="tablist" aria-label="Choose sign in or registration">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={mode === "login" ? "active" : ""}
              onClick={() => setMode("login")}
            >
              Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={mode === "register" ? "active" : ""}
              onClick={() => setMode("register")}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} autoComplete="off">
          {mode === "register" && (
            <label className="checkout-login-field">
              Full Name
              <input
                type="text"
                name="fullName"
                placeholder="Enter your full name"
                autoComplete="name"
                required
              />
            </label>
          )}

          <label className="checkout-login-field">
            Email Address
            <input
              type="email"
                name={mode === "register" ? "email" : "checkoutLoginEmail"}
              placeholder="Enter your email address"
                autoComplete="off"
              required
            />
          </label>

          <label className="checkout-login-field">
            Password
            <div className="checkout-password-wrap">
              <input
                type={showPassword ? "text" : "password"}
                name={mode === "register" ? "password" : "checkoutLoginPassword"}
                placeholder="Enter your password"
                autoComplete="new-password"
                minLength={mode === "register" ? 6 : undefined}
                required
              />

              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          {mode === "register" && (
            <label className="checkout-login-field">
              Confirm Password
              <div className="checkout-password-wrap">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  name="confirmPassword"
                  placeholder="Confirm your password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((visible) => !visible)}
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
          )}

          {mode === "login" && (
            <div className="checkout-login-forgot">
              <Link to="/forgot-password" onClick={onClose}>
                Forgot Password?
              </Link>
            </div>
          )}

          <button
            type="submit"
            className="btn checkout-login-submit"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : mode === "register"
                ? "Create Account & Continue"
                : "Login & Continue"}
          </button>
          </form>

          <p className="checkout-login-register">
            {mode === "login" ? (
              <>New to ShopNest? <button type="button" onClick={() => setMode("register")}>Create an account</button></>
            ) : (
              <>Already have an account? <button type="button" onClick={() => setMode("login")}>Login here</button></>
            )}
          </p>
        </div>
      </div>
    </div>
  ), document.body);
}

// function CheckoutLoginModal({ onClose }) {
//   const { setUser } = useStore();
//   const navigate = useNavigate();

//   const [type, setType] = useState('login');

//   const handleSubmit = (e) => {
//     e.preventDefault();

//     const email = e.target.email.value;
//     const name =
//       type === 'register'
//         ? e.target.name.value
//         : 'ShopNest Customer';

//     if (type === 'forgot') {
//       toast.success(
//         'If the address exists, a reset link will be sent.'
//       );
//       return;
//     }

//     if (type === 'register') {
//       const password = e.target.password.value;
//       const confirmPassword = e.target.confirmPassword.value;

//       if (password !== confirmPassword) {
//         toast.error('Passwords do not match');
//         return;
//       }
//     }

//     setUser({ name, email });

//     toast.success(
//       type === 'login'
//         ? 'Welcome back!'
//         : 'Account created successfully!'
//     );

//     onClose();
//     navigate('/checkout');
//   };

//   return (
//     <div
//       className="checkout-modal-overlay"
//       onClick={onClose}
//     >
//       <div
//         className="checkout-login-modal"
//         onClick={(e) => e.stopPropagation()}
//       >
//         <button
//           type="button"
//           className="checkout-modal-close"
//           onClick={onClose}
//           aria-label="Close"
//         >
//           <X size={22} />
//         </button>

//         <span className="eyebrow">SHOPNEST</span>

//         <h2>
//           {type === 'login'
//             ? 'Welcome Back'
//             : type === 'register'
//             ? 'Create Account'
//             : 'Forgot Password?'}
//         </h2>

//         <p>
//           {type === 'login'
//             ? 'Login to continue with your order.'
//             : type === 'register'
//             ? 'Create your account and start shopping.'
//             : "Enter your email address to receive a reset link."}
//         </p>

//         <form onSubmit={handleSubmit}>
//           {type === 'register' && (
//             <label className="checkout-modal-field">
//               Full Name
//               <input
//                 type="text"
//                 name="name"
//                 placeholder="Enter your name"
//                 required
//               />
//             </label>
//           )}

//           <label className="checkout-modal-field">
//             Email Address
//             <input
//               type="email"
//               name="email"
//               placeholder="Enter your email"
//               required
//             />
//           </label>

//           {type !== 'forgot' && (
//             <label className="checkout-modal-field">
//               Password
//               <input
//                 type="password"
//                 name="password"
//                 placeholder="Enter your password"
//                 required
//               />
//             </label>
//           )}

//           {type === 'register' && (
//             <label className="checkout-modal-field">
//               Confirm Password
//               <input
//                 type="password"
//                 name="confirmPassword"
//                 placeholder="Confirm your password"
//                 required
//               />
//             </label>
//           )}

//           {type === 'login' && (
//             <div className="checkout-modal-links">
//               <button
//                 type="button"
//                 onClick={() => setType('forgot')}
//               >
//                 Forgot Password?
//               </button>
//             </div>
//           )}

//           <button className="btn full" type="submit">
//             {type === 'login'
//               ? 'Login & Continue'
//               : type === 'register'
//               ? 'Create Account'
//               : 'Send Reset Link'}
//           </button>
//         </form>

//         <div className="checkout-modal-bottom">
//           {type === 'login' ? (
//             <>
//               Don't have an account?{' '}
//               <button onClick={() => setType('register')}>
//                 Register
//               </button>
//             </>
//           ) : (
//             <>
//               Already have an account?{' '}
//               <button onClick={() => setType('login')}>
//                 Login
//               </button>
//             </>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// }







function Checkout() {
  const { cart, user, setCart, refreshCatalog } = useStore();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('Cash on Delivery');
  const [coupon, setCoupon] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveAddress, setSaveAddress] = useState(true);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [idempotencyKey] = useState(() => window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`);
  const [catalog, setCatalog] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [address, setAddress] = useState({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '', address: '', address2: '', city: '', state: '', country: 'India', pincode: '' });
  const [errors, setErrors] = useState({});
  const applySavedAddress = (saved) => { if (!saved) return; setSelectedAddressId(String(saved._id || '')); setAddress(current => ({ ...current, name: saved.fullName || user?.name || current.name, email: user?.email || current.email, phone: saved.mobile || current.phone, address: saved.house || '', address2: saved.area || '', city: saved.city || '', state: saved.state || '', pincode: saved.pincode || '' })); setErrors({}); setSaveAddress(false); };
  useEffect(() => { api.get('/users/addresses').then(response => { const list = response.data || []; setSavedAddresses(list); const saved = list.find(item => item.isDefault) || list[0]; if (saved) applySavedAddress(saved); }).catch(() => { }); }, []);
  useEffect(() => { api.get('/products').then(response => setCatalog(response.data || [])).catch(error => setCatalogError(error.response?.data?.message || 'Unable to verify current product prices.')).finally(() => setCatalogLoading(false)); }, []);
  const verifiedCart = cart.map(item => { const match = catalog.find(product => String(product._id) === String(item._id || item.id)) || catalog.find(product => product.name?.toLowerCase() === item.name?.toLowerCase()); return { ...item, backendProduct: match, unitPrice: match?.price ?? item.price }; });
  const subtotal = verifiedCart.reduce((sum, item) => sum + Number(item.unitPrice) * Number(item.qty), 0);
  const discount = appliedCoupon === 'SHOP500' && subtotal >= 3000 ? 500 : 0;
  const delivery = subtotal - discount >= 999 ? 0 : (subtotal ? 99 : 0);
  const tax = Math.round((subtotal - discount) * .18);
  const total = subtotal - discount + delivery + tax;
  const updateAddress = (event) => { const { name, value } = event.target; setSelectedAddressId(''); setAddress(current => ({ ...current, [name]: value })); setErrors(current => ({ ...current, [name]: '' })); };
  const validateAddress = () => { const next = {};['name', 'email', 'phone', 'address', 'city', 'state', 'country', 'pincode'].forEach(key => { if (!String(address[key] || '').trim()) next[key] = 'This field is required'; }); if (address.email && !/^\S+@\S+\.\S+$/.test(address.email)) next.email = 'Enter a valid email address'; if (address.phone && !/^(?:\+91)?[6-9]\d{9}$/.test(address.phone.replace(/[\s-]/g, ''))) next.phone = 'Enter a valid Indian mobile number'; if (address.pincode && !/^\d{6}$/.test(address.pincode)) next.pincode = 'Enter a valid 6-digit PIN code'; setErrors(next); return Object.keys(next).length === 0; };
  const applyCoupon = () => { const code = coupon.trim().toUpperCase(); if (code === 'SHOP500' && subtotal >= 3000) { setAppliedCoupon(code); toast.success('Coupon applied: ₹500 off'); } else { setAppliedCoupon(''); toast.error('Enter a valid coupon code. SHOP500 applies to orders over ₹3,000.'); } };
  const placeOrder = async () => { if (busy) return; if (!cart.length) { toast.error('Your cart is empty. Add a product before checkout.'); navigate('/shop'); return; } if (catalogLoading) { toast.info('Checking product prices and availability…'); return; } if (catalogError || verifiedCart.some(item => !item.backendProduct)) { toast.error(catalogError || 'A product in your cart is no longer available.'); return; } if (verifiedCart.some(item => item.backendProduct.stock < item.qty)) { toast.error('One or more products do not have enough stock. Update your cart and try again.'); return; } if (paymentMethod !== 'Cash on Delivery') { toast.error('Online payments are not available yet. Choose Cash on Delivery to place this order.'); return; } try { setBusy(true); const response = await api.post('/orders', { items: verifiedCart.map(item => ({ productId: item.backendProduct._id, name: item.name, quantity: item.qty })), shippingAddress: address, paymentMethod, couponCode: appliedCoupon, idempotencyKey, whatsappOptIn }); if (saveAddress && !selectedAddressId) { try { await api.post('/users/addresses', { fullName: address.name, mobile: address.phone.replace(/\D/g, '').slice(-10), house: address.address, area: address.address2, city: address.city, state: address.state, pincode: address.pincode, isDefault: true }); } catch { toast.info('Order placed. This address could not be saved for future orders.'); } } setCart([]); refreshCatalog(); toast.success('Order placed successfully!'); navigate(`/order-success/${response.data._id}`, { replace: true, state: { order: response.data } }); } catch (error) { toast.error(error.response?.data?.message || 'Unable to place your order. Please try again.'); } finally { setBusy(false); } };
  const field = (name, label, options = {}) => <label className={`checkout-field ${options.wide ? 'checkout-wide' : ''}`} key={name}>{label}{options.optional && <small> (Optional)</small>}<input name={name} value={address[name]} onChange={updateAddress} placeholder={options.placeholder || label} type={options.type || 'text'} autoComplete={options.autoComplete || 'off'} />{errors[name] && <small className="checkout-error">{errors[name]}</small>}</label>;
  if (!cart.length) return <div className="wrap page checkout-page"><div className="breadcrumbs"><Link to="/">Home</Link> › <Link to="/cart">Cart</Link> › Checkout</div><section className="checkout-empty"><span><ShoppingCart size={30} /></span><h1>Your cart is empty</h1><p>Add something you love before continuing to checkout.</p><Link className="btn" to="/shop">Continue Shopping <ArrowRight size={16} /></Link></section></div>;
  return <div className="wrap page checkout-page">
    <div className="breadcrumbs"><Link to="/">Home</Link> › <Link to="/cart">Cart</Link> › Checkout</div>
    <div className="checkout-heading"><span className="eyebrow">SECURE CHECKOUT</span><h1>Complete Your Order</h1><p>Enter your delivery details and choose how you would like to pay.</p></div>
    <div className="checkout-progress" aria-label="Checkout progress">{[['Shipping Address', MapPin], ['Payment Method', CreditCard], ['Order Review', ClipboardCheck]].map(([title, Icon], index) => { const stepNumber = index + 1; const complete = step > stepNumber; return <button type="button" key={title} className={step === stepNumber ? 'active' : complete ? 'complete' : 'upcoming'} onClick={() => complete && setStep(stepNumber)} disabled={stepNumber > step} aria-current={step === stepNumber ? 'step' : undefined}><span className="checkout-step-icon"><Icon size={20} />{complete && <Check className="checkout-step-check" size={11} />}</span><span className="checkout-step-label">{title}</span></button>; })}</div>
    <div className="checkout-columns"><section className="checkout-panel">
      {step === 1 && <><div className="checkout-panel-title"><MapPin /><div><h2>Shipping Address</h2><p>Enter your delivery details</p></div></div>{savedAddresses.length > 0 && <div className="checkout-saved-list">{savedAddresses.map(sa => <button type="button" key={sa._id} className={`checkout-saved-card ${selectedAddressId === String(sa._id) ? 'selected' : ''}`} onClick={() => applySavedAddress(sa)}><b>{sa.fullName} {sa.isDefault && '(Default)'}</b><small>{sa.house}{sa.area ? `, ${sa.area}` : ''}, {sa.city}, {sa.state} – {sa.pincode}</small><small>{sa.mobile}</small></button>)}</div>}<div className="checkout-address-grid">{field('name', 'Full Name', { autoComplete: 'name' })}{field('email', 'Email Address', { type: 'email', autoComplete: 'email' })}{field('phone', 'Mobile Number', { type: 'tel', autoComplete: 'tel', wide: true })}{field('address', 'Address Line 1', { autoComplete: 'address-line1', wide: true })}{field('address2', 'Address Line 2', { optional: true, autoComplete: 'address-line2', wide: true })}<label className="checkout-field">City<input name="city" value={address.city} onChange={updateAddress} autoComplete="address-level2" /><span className="checkout-error">{errors.city}</span></label><label className="checkout-field">State<input name="state" value={address.state} onChange={updateAddress} autoComplete="address-level1" /><span className="checkout-error">{errors.state}</span></label><label className="checkout-field">Country<select name="country" value={address.country} onChange={updateAddress}><option>India</option></select><span className="checkout-error">{errors.country}</span></label>{field('pincode', 'PIN Code', { autoComplete: 'postal-code' })}</div><label className="checkout-save-address"><input type="checkbox" checked={saveAddress} onChange={event => setSaveAddress(event.target.checked)} /> Save this address for future orders</label><button className="btn checkout-action" type="button" onClick={() => validateAddress() && setStep(2)}>Continue to Payment <ArrowRight /></button></>}
      {step === 2 && <><div className="checkout-panel-title"><CreditCard /><div><h2>Payment Method</h2><p>Select how you would like to pay</p></div></div><div className="payment-options">{[['Cash on Delivery', Wallet, 'Pay when your order arrives'], ['UPI', TicketPercent, 'UPI apps and UPI ID'], ['Credit Card', CreditCard, 'Visa, Mastercard and more'], ['Debit Card', CreditCard, 'All major debit cards'], ['Net Banking', Building2, 'Pay through your bank']].map(([method, Icon, description]) => <label className={`payment-option ${paymentMethod === method ? 'selected' : ''}`} key={method}><input type="radio" name="paymentMethod" value={method} checked={paymentMethod === method} onChange={() => setPaymentMethod(method)} /><Icon /><span><b>{method}</b><small>{description}</small></span></label>)}</div>{paymentMethod !== 'Cash on Delivery' && <div className="checkout-payment-note" role="status">Online payments are not enabled because no verified payment gateway is connected. Choose Cash on Delivery to continue securely.</div>}<div className="checkout-button-row"><button type="button" className="btn btn-light" onClick={() => setStep(1)}><ArrowLeft /> Edit Address</button><button type="button" className="btn checkout-action" disabled={paymentMethod !== 'Cash on Delivery'} onClick={() => setStep(3)}>Review Order <ArrowRight /></button></div></>}
      {step === 3 && <><div className="checkout-panel-title"><CheckCircle2 /><div><h2>Review Your Order</h2><p>Check your details before placing the order</p></div></div><div className="review-block"><div><h3>Shipping Address</h3><button type="button" onClick={() => setStep(1)}>Edit</button></div><p>{address.name}<br />{address.address}{address.address2 && `, ${address.address2}`}<br />{address.city}, {address.state} {address.pincode}<br />{address.phone} · {address.email}</p></div><div className="review-block"><div><h3>Payment Method</h3><button type="button" onClick={() => setStep(2)}>Edit</button></div><p>{paymentMethod}</p></div><label className="whatsapp-consent"><input type="checkbox" checked={whatsappOptIn} onChange={event => setWhatsappOptIn(event.target.checked)} /> Send me WhatsApp updates about this order. You can withdraw consent anytime by contacting ShopNest support. This does not include marketing messages.</label><div className="review-items">{verifiedCart.map(item => <div className="review-item" key={item.id}><img src={item.image} alt={item.name} /><span><b>{item.name}</b><small>Qty: {item.qty}</small></span><strong>{money(item.unitPrice * item.qty)}</strong></div>)}</div>{catalogError && <p className="checkout-error">{catalogError}</p>}<button className="btn checkout-action" type="button" disabled={busy || catalogLoading || !!catalogError || verifiedCart.some(item => !item.backendProduct)} onClick={placeOrder}>{busy ? 'Placing Order...' : catalogLoading ? 'Verifying products…' : `Place Order · ${money(total)}`}</button><p className="checkout-secure"><ShieldCheck /> Order totals and stock are verified securely by ShopNest.</p></>}
    </section><aside className="checkout-summary"><h2><ShoppingCart /> Order Summary <small>({cart.reduce((sum, item) => sum + item.qty, 0)} items)</small></h2><div className="checkout-summary-items">{verifiedCart.map(item => <div className="checkout-summary-item" key={item.id}><img src={item.image} alt={item.name} /><span><b>{item.name}</b><small>Qty: {item.qty}{item.backendProduct && item.backendProduct.stock < item.qty ? ' · Low stock' : ''}</small></span><strong>{money(item.unitPrice * item.qty)}</strong></div>)}</div>{catalogError && <p className="checkout-error">{catalogError}</p>}<div className="checkout-coupon"><input aria-label="Coupon code" placeholder="Enter coupon code" value={coupon} onChange={event => setCoupon(event.target.value)} /><button type="button" onClick={applyCoupon}>Apply</button></div><div className="checkout-totals"><div><span>Subtotal</span><b>{money(subtotal)}</b></div><div><span>Discount</span><b className="green">− {money(discount)}</b></div><div><span>Delivery Charges</span><b className="green">{delivery ? money(delivery) : 'Free'}</b></div><div><span>Tax (GST 18%)</span><b>{money(tax)}</b></div><div className="checkout-total"><strong>Total Payable</strong><strong>{money(total)}</strong></div></div><div className="checkout-trust"><ShieldCheck /><span><b>Secure Checkout</b><small>Your order is protected and verified.</small></span></div></aside></div></div>;
}
function OrderSuccess() { const location = useLocation(); const { id } = useParams(); const [order, setOrder] = useState(location.state?.order || null); const [loading, setLoading] = useState(!location.state?.order); useEffect(() => { if (!order && id) api.get(`/orders/${id}`).then(response => setOrder(response.data)).catch(error => toast.error(error.response?.data?.message || 'Unable to load this order.')).finally(() => setLoading(false)); }, [id, order]); return <div className="wrap page order-success"><CheckCircle2 /><h1>{loading ? 'Loading your order…' : 'Thank you for your order!'}</h1>{!loading && <><p>Your order has been placed successfully!</p>{order?.emailSent === true && <p>Order confirmation details have been sent to your registered email address.</p>}{order && <div className="success-card"><b>Order ID</b><strong>{order.orderId || order._id}</strong><span>Payment: {order.paymentMethod} · {order.paymentStatus}</span><span>Total: {money(order.total)}</span><span>Delivering to: {order.shippingAddress?.name}, {order.shippingAddress?.city}, {order.shippingAddress?.state}</span></div>}<div><Link className="btn" to="/shop">Continue Shopping</Link><Link className="btn btn-light" to="/orders">View My Orders</Link></div></>}</div> }
function Field({ label, wide }) { return <label className={wide ? 'field wide' : 'field'}>{label}<input required placeholder={label} /></label> }
// function Auth({type}){const nav=useNavigate();const{setUser}=useStore();const titles={login:'Welcome Back',register:'Create Account',forgot:'Forgot Password?'};return <div className="auth-wrap wrap"><div className="auth-art"><img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=900" alt="Warm home decor"/></div><form className="auth-card" onSubmit={e=>{e.preventDefault();if(type==='forgot'){toast.success('If the address exists, a reset link will be sent.');return}let email=e.target.email.value;setUser({name:e.target.name?.value||'ShopNest Customer',email});toast.success(type==='login'?'Welcome back!':'Account created');nav('/profile')}}><span className="eyebrow">SHOPNEST</span><h2>{titles[type]}</h2><p>{type==='login'?'Login to your account':type==='register'?'Join ShopNest and start shopping!':"No worries. We'll email you a reset link."}</p>{type==='register'&&<Field label="Full Name"/>}<Field label="Email Address"/>{type!=='forgot'&&<Field label="Password"/>}{type==='register'&&<Field label="Confirm Password"/>}{type==='login'&&<div className="auth-extra"><label><input type="checkbox"/> Remember me</label><Link to="/forgot-password">Forgot Password?</Link></div>}<button className="btn full">{type==='login'?'Login':type==='register'?'Register':'Send Reset Link'}</button>{type!=='forgot'&&<><div className="or">or continue with</div><button type="button" className="social" onClick={()=>toast.info('Configure Google OAuth to enable this option')}>Continue with Google</button><button type="button" className="social" onClick={()=>toast.info('Configure Facebook OAuth to enable this option')}>Continue with Facebook</button></>}<p className="auth-bottom">{type==='login'?"Don't have an account?":'Already have an account?'} <Link to={type==='login'?'/register':'/login'}>{type==='login'?'Register':'Login'}</Link></p></form></div>}

function Auth({ type }) {
  const nav = useNavigate();
  const location = useLocation();
  const { setUser } = useStore();
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginEmail, setLoginEmail] = useState(() => location.state?.email || '');
  const [otp, setOtp] = useState('');
  const [otpStage, setOtpStage] = useState('email');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [adminPasswordMode, setAdminPasswordMode] = useState(type === 'admin-login');
  const loginFlow = type === 'login' || type === 'admin-login';
  const requestedPath = location.state?.from;
  const safeCustomerDestination = typeof requestedPath === 'string' && requestedPath.startsWith('/') && !requestedPath.startsWith('//') && !requestedPath.startsWith('/admin') ? requestedPath : '/';
  const safeAdminDestination = typeof requestedPath === 'string' && (requestedPath === '/admin' || (requestedPath.startsWith('/admin/') && !requestedPath.startsWith('/admin/login'))) ? requestedPath : '/admin/dashboard';
  useEffect(() => {
    setAdminPasswordMode(type === 'admin-login');
    setOtpStage('email');
    setOtp('');
    setResendSeconds(0);
  }, [type]);
  useEffect(() => {
    if (otpStage !== 'verify' || resendSeconds <= 0) return undefined;
    const timer = window.setTimeout(() => setResendSeconds(seconds => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [otpStage, resendSeconds]);
  const titles = {
    login: "Welcome Back",
    "admin-login": "Administrator Login",
    register: "Create Account",
    forgot: "Forgot Password?"
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const form = e.target;
    const email = (type === 'login' ? loginEmail : form.email.value).trim().toLowerCase();
    const password = form.password?.value;

    if (type === "forgot") {
      try {
        setSubmitting(true);
        const { data } = await api.post("/auth/forgot-password", { email });
        toast.success(data.message || "Reset instructions processed.");
        form.reset();
      } catch (error) {
        toast.error(error.response?.data?.message || "Unable to send reset request.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (type === "register") {
      const name = form.fullName.value.trim();
      const confirmPassword = form.confirmPassword.value;

      if (password.length < 6) {
        toast.error("Password must be at least 6 characters.");
        return;
      }

      if (password !== confirmPassword) {
        toast.error("Passwords do not match!");
        return;
      }

      try {
        setSubmitting(true);
        const response = await api.post("/auth/register", {
          name,
          email,
          password
        });
        const data = response?.data;
        const token = data?.token;
        const registeredUser = data?.user;
        const tokenParts = typeof token === 'string' ? token.split('.') : [];
        const validToken = tokenParts.length === 3 && tokenParts.every(part => part.length > 0);
        const userId = registeredUser?.id || registeredUser?._id;

        if (response.status < 200 || response.status >= 300 || data?.success === false) {
          throw new Error(data?.message || 'Registration was not successful. Please try again.');
        }
        if (!validToken) {
          throw new Error('Your account may have been created, but the server did not return a valid sign-in token. Please try logging in.');
        }
        if (!registeredUser || !userId || typeof registeredUser.name !== 'string' || !registeredUser.name.trim() || typeof registeredUser.email !== 'string' || !registeredUser.email.trim() || registeredUser.role !== 'user' || registeredUser.isActive === false) {
          throw new Error('Your account may have been created, but the server returned incomplete customer details. Please try logging in.');
        }

        localStorage.setItem('sn-token', token);
        localStorage.setItem('sn-user', JSON.stringify(registeredUser));
        setUser(registeredUser);
        toast.success('Registration successful!');
        nav(safeCustomerDestination, { replace: true });

      } catch (error) {
        toast.error(
          error.response?.data?.message ||
          (!error.response && error.code === 'ERR_NETWORK'
            ? 'Unable to reach the ShopNest server. Check your connection and try again.'
            : error.message) ||
          "Registration failed. Please try again."
        );
      } finally {
        setSubmitting(false);
      }

      return;
    }

    if (type === 'login' && !adminPasswordMode) {
      try {
        setSubmitting(true);
        if (otpStage === 'email') {
          const { data } = await api.post('/auth/send-otp', { email });
          setOtp('');
          setOtpStage('verify');
          setResendSeconds(60);
          toast.info(data.message || 'If your account can use email login, a verification code will arrive shortly.');
          return;
        }

        const { data } = await api.post('/auth/verify-otp', { email, otp });
        const { token, user: authenticatedUser } = data;
        if (!token || !authenticatedUser || authenticatedUser.role !== 'user') {
          throw new Error('Unable to verify this account or code. Check your details and try again.');
        }
        localStorage.setItem('sn-token', token);
        localStorage.setItem('sn-user', JSON.stringify(authenticatedUser));
        setUser(authenticatedUser);
        toast.success('Login successful! Welcome to ShopNest.');
        nav(safeCustomerDestination, { replace: true });
      } catch (error) {
        toast.error(error.response?.data?.message || error.message || 'Unable to verify this account or code. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      setSubmitting(true);
      const response = await api.post("/auth/login", {
        email,
        password
      });

      const { token, user: authenticatedUser } = response.data;

      if (!token || !authenticatedUser || !['admin', 'user'].includes(authenticatedUser.role) || authenticatedUser.isActive === false || (adminPasswordMode && authenticatedUser.role !== 'admin')) {
        throw new Error('Administrator access is required to sign in here.');
      }

      localStorage.setItem("sn-token", token);
      localStorage.setItem("sn-user", JSON.stringify(authenticatedUser));
      setUser(authenticatedUser);

      toast.success("Login successful!");
      const target = authenticatedUser.role === "admin" ? safeAdminDestination : safeCustomerDestination;
      nav(target, { replace: true });

    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        "Invalid email or password."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resendOtp = async () => {
    if (submitting || resendSeconds > 0) return;
    try {
      setSubmitting(true);
      const { data } = await api.post('/auth/resend-otp', { email: loginEmail.trim().toLowerCase() });
      setOtp('');
      setResendSeconds(60);
      toast.info(data.message || 'If your account can use email login, a new verification code will arrive shortly.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'We could not send a verification code right now. Please try again later.');
    } finally {
      setSubmitting(false);
    }
  };

  const changeLoginEmail = () => {
    setOtpStage('email');
    setOtp('');
    setResendSeconds(0);
  };

  return (
    <form className="auth-card sn-auth-card" onSubmit={handleSubmit}>
        <span className="eyebrow">SHOPNEST</span>
        <h2>{type === 'register' ? <><span>Create</span> <span className="sn-auth-title-accent">Account</span></> : titles[type]}</h2>

        <p>
          {loginFlow
            ? adminPasswordMode ? "Administrator password login" : otpStage === 'verify' ? 'Enter the 6-digit code sent to your email address.' : 'Enter your email to receive a secure login code.'
            : type === "register"
              ? "Join ShopNest and start shopping!"
              : "No worries. We'll email you a reset link."}
        </p>

        {type === "register" && (
          <label className="field">
            Full Name
            <input name="fullName" placeholder="Full Name" required />
          </label>
        )}

        <label className="field">
          Email Address
          <input
            name="email"
            type="email"
            placeholder="Email Address"
            required
            value={loginFlow ? loginEmail : undefined}
            onChange={loginFlow ? event => setLoginEmail(event.target.value) : undefined}
            readOnly={type === 'login' && otpStage === 'verify' && !adminPasswordMode}
          />
        </label>

        {type === "login" && otpStage === 'verify' && !adminPasswordMode && (
          <div className="otp-verification-block">
            <label className="field">
              6-digit verification code
              <input
                className="otp-code-input"
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="••••••"
                value={otp}
                onChange={event => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
            </label>
            <div className="otp-actions">
              <button type="button" className="auth-method-link" onClick={resendOtp} disabled={submitting || resendSeconds > 0}>
                {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : 'Resend code'}
              </button>
              <button type="button" className="auth-method-link" onClick={changeLoginEmail} disabled={submitting}>Change email</button>
            </div>
            <small className="otp-validity-note">The code expires after 5 minutes. Never share it with anyone.</small>
          </div>
        )}

        {(type === "register" || (loginFlow && adminPasswordMode)) && (
          <label className="field">
            Password

            <div
              style={{
                position: "relative",
                width: "100%",
                display: "block"
              }}
            >
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                autoComplete="current-password"
                required
                style={{
                  width: "100%",
                  height: "48px",
                  padding: "11px 48px 11px 12px",
                  boxSizing: "border-box"
                }}
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                style={{
                  position: "absolute",
                  right: "12px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: "28px",
                  height: "28px",
                  padding: 0,
                  margin: 0,
                  border: "none",
                  background: "transparent",
                  color: "#587b4b",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  zIndex: 2
                }}
              >
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </label>
        )}
        {type === "register" && (
          <label className="field">
            Confirm Password
            <input
              name="confirmPassword"
              type="password"
              placeholder="Confirm Password"
              required
            />
          </label>
        )}

        {loginFlow && (
          <div className="auth-extra">
            {adminPasswordMode && <label><input type="checkbox" /> Remember me</label>}
            <Link to="/forgot-password">Forgot Password?</Link>
          </div>
        )}

        <button type="submit" className="btn full" disabled={submitting}>
          {submitting
            ? "Please wait..."
            : loginFlow
              ? adminPasswordMode ? "Login" : otpStage === 'verify' ? "Verify & Login" : "Send OTP"
              : type === "register"
                ? "Register"
                : "Send Reset Link"}
        </button>

        {type === 'login' && otpStage === 'email' && (
          <button type="button" className="auth-method-link auth-mode-switch" onClick={() => setAdminPasswordMode(mode => !mode)}>
            {adminPasswordMode ? 'Use customer email OTP' : 'Administrator? Sign in with password'}
          </button>
        )}

        {type !== "forgot" && (
          <>
            <div className="or">or continue with</div>
            <button
              type="button"
              className="social"
              onClick={() => toast.info("Configure Google OAuth to enable this option")}
            >
              Continue with Google
            </button>
            <button
              type="button"
              className="social"
              onClick={() => toast.info("Configure Facebook OAuth to enable this option")}
            >
              Continue with Facebook
            </button>
          </>
        )}

        <p className="auth-bottom">
          {type === 'admin-login' ? 'Administrator access only.' : loginFlow ? "Don't have an account?" : "Already have an account?"}
          {" "}
          <Link to={type === 'admin-login' ? '/login' : loginFlow ? '/register' : '/login'} state={location.state}>
            {type === 'admin-login' ? 'Customer sign in' : loginFlow ? "Register" : "Login"}
          </Link>
        </p>
    </form>
  );
}

// function Profile(){const{user,setUser}=useStore();if(!user)return <div className="wrap page empty"><h2>Please log in to view your profile</h2><Link className="btn" to="/login">Login</Link></div>;return <div className="wrap page account-layout"><AccountSide/><section className="account-content"><h2>My Profile</h2><form onSubmit={e=>{e.preventDefault();toast.success('Profile updated successfully')}}><Field label="Full Name"/><Field label="Email Address"/><Field label="Mobile Number"/><button className="btn">Update Profile</button></form></section></div>}


function AccountSection({ section, user, setUser, orders, ordersLoading, wish, navigate }) {
  const [filter, setFilter] = useState('All Orders');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [expanded, setExpanded] = useState('');
  const [addresses, setAddresses] = useState([]);
  const [addressForm, setAddressForm] = useState(false);
  const [editId, setEditId] = useState('');
  const [addressBusy, setAddressBusy] = useState(false);
  const [noticeTab, setNoticeTab] = useState('All');
  const [readNotices, setReadNotices] = useState(() => JSON.parse(localStorage.getItem(`sn-notices-${user.id || user._id}`) || '[]'));
  const [profileBusy, setProfileBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const statuses = ['All Orders', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
  const loadAddresses = () => api.get('/users/addresses').then(r => setAddresses(r.data || [])).catch(e => toast.error(e.response?.data?.message || 'Unable to load saved addresses.'));
  useEffect(() => { if (section === 'addresses') loadAddresses(); }, [section]);
  const saveAddress = async e => { e.preventDefault(); const f = e.currentTarget; const data = Object.fromEntries(new FormData(f)); data.isDefault = f.isDefault.checked; try { setAddressBusy(true); const r = editId ? await api.put(`/users/addresses/${editId}`, data) : await api.post('/users/addresses', data); setAddresses(r.data); setAddressForm(false); setEditId(''); toast.success('Address saved.'); } catch (err) { toast.error(err.response?.data?.message || 'Unable to save address.'); } finally { setAddressBusy(false); } };
  const deleteAddress = async id => { if (!window.confirm('Delete this saved address?')) return; try { const r = await api.delete(`/users/addresses/${id}`); setAddresses(r.data); toast.success('Address deleted.'); } catch (e) { toast.error(e.response?.data?.message || 'Unable to delete address.'); } };
  const filteredOrders = orders.filter(o => (filter === 'All Orders' || String(o.status || 'Processing').toLowerCase() === filter.toLowerCase()) && (`${o.orderId || o._id} ${o.items?.map(i => i.name).join(' ') || ''}`).toLowerCase().includes(query.toLowerCase())).sort((a, b) => (new Date(b.createdAt) - new Date(a.createdAt)) * (sort === 'newest' ? 1 : -1));
  if (section === 'orders') return <section className="my-account-panel account-extra"><header className="account-extra-title"><div><h2>My Orders</h2><p>Track, manage and review your purchases in one place.</p></div></header><div className="account-order-stats">{[['Total Orders', orders.length], ['Processing', orders.filter(o => /processing/i.test(o.status)).length], ['Shipped', orders.filter(o => /shipped/i.test(o.status)).length], ['Delivered', orders.filter(o => /delivered/i.test(o.status)).length]].map(x => <div key={x[0]}><strong>{x[1]}</strong><small>{x[0]}</small></div>)}</div><div className="account-order-tools"><div className="account-filter-row">{statuses.map(s => <button type="button" className={s === filter ? 'selected' : ''} key={s} onClick={() => setFilter(s)}>{s}</button>)}</div><input aria-label="Search orders" placeholder="Search by order ID or product" value={query} onChange={e => setQuery(e.target.value)} /><select aria-label="Sort orders" value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Recent Orders</option><option value="oldest">Oldest Orders</option></select></div>{ordersLoading ? <p className="my-account-empty-note">Loading orders…</p> : filteredOrders.length ? filteredOrders.map(o => <article className="account-order-card" key={o._id}><div className="account-order-card-head"><b>Order #{o.orderId || o._id}</b><span>Placed {new Date(o.createdAt).toLocaleDateString()}</span><strong className="green">{o.status || 'Processing'}</strong></div><div className="account-order-items">{o.items?.map((i, n) => <div key={`${o._id}-${n}`}>{i.image ? <img src={i.image} alt="" /> : <Package />}<span><b>{i.name}</b><small>Qty: {i.quantity}</small><strong>{money(i.price * i.quantity)}</strong></span></div>)}</div><div className="account-order-card-foot"><span>{o.paymentMethod} · {o.paymentStatus || 'Pending'}</span><b>Total {money(o.total)}</b><button type="button" onClick={() => setExpanded(expanded === o._id ? '' : o._id)}>{expanded === o._id ? 'Hide details' : 'View details'}</button></div>{expanded === o._id && <div className="account-order-detail"><p><b>Shipping to:</b> {o.shippingAddress?.name}, {o.shippingAddress?.address}, {o.shippingAddress?.city}, {o.shippingAddress?.state} {o.shippingAddress?.pincode}</p><p><b>Payment:</b> {o.paymentMethod} ({o.paymentStatus || 'Pending'})</p><p><b>Status:</b> {o.status || 'Processing'} · {o.trackingNumber || 'Tracking information is not available yet.'}</p></div>}</article>) : <p className="my-account-empty-note">No orders match this filter.</p>}<CustomerReturns /></section>;
  if (section === 'wishlist') return <Wishlist embedded />;
  if (section === 'addresses') return <section className="my-account-panel account-extra"><header className="account-extra-title"><div><h2>My Saved Addresses</h2><p>Manage your delivery addresses for a faster checkout experience.</p></div><button className="my-account-solid-button" type="button" onClick={() => { setEditId(''); setAddressForm(!addressForm) }}><Plus size={15} /> Add New Address</button></header>{addressForm && <form key={editId || 'new'} className="account-address-form" onSubmit={saveAddress}><label>Address Type<select name="type" defaultValue={addresses.find(a => String(a._id) === String(editId))?.type || 'Home'}><option>Home</option><option>Office</option><option>Other</option></select></label>{[['fullName', 'Recipient Name'], ['mobile', 'Mobile Number'], ['house', 'House / Flat No.'], ['area', 'Street / Locality'], ['city', 'City'], ['state', 'State'], ['pincode', 'PIN Code']].map(([key, label]) => <label key={key}>{label}<input name={key} required defaultValue={addresses.find(a => String(a._id) === String(editId))?.[key] || ''} maxLength={key === 'mobile' ? 10 : key === 'pincode' ? 6 : undefined} /></label>)}<label className="account-address-default"><input type="checkbox" name="isDefault" defaultChecked={addresses.find(a => String(a._id) === String(editId))?.isDefault} /> Default address</label><div className="account-wide"><button className="my-account-solid-button" disabled={addressBusy}>{addressBusy ? 'Saving…' : 'Save Address'}</button><button className="my-account-cancel-button" type="button" onClick={() => { setAddressForm(false); setEditId('') }}>Cancel</button></div></form>}{addresses.map((a, i) => <article className="account-address-card" key={a._id}><div><h3>{a.type || a.label || ['Home', 'Office', 'Other'][i % 3]} {a.isDefault && <small>Default Address</small>}</h3><p><b>{a.fullName}</b> · {a.mobile}<br />{a.house}, {a.area}, {a.city}, {a.state} – {a.pincode}</p></div><div><button onClick={() => { setEditId(a._id); setAddressForm(true) }}>Edit</button><button onClick={() => deleteAddress(a._id)}>Delete</button>{!a.isDefault && <button onClick={async () => { try { const r = await api.put(`/users/addresses/${a._id}`, { ...a, isDefault: true }); setAddresses(r.data) } catch (e) { toast.error(e.response?.data?.message || 'Unable to set default address') } }}>Set as Default</button>}</div></article>)}{!addresses.length && !addressForm && <p className="my-account-empty-note">No saved addresses yet.</p>}</section>;
  if (section === 'profile') return <section className="my-account-panel account-extra"><h2>Personal Information</h2><p>Manage your personal details and contact information.</p><div className="account-profile-portrait">{user.avatar ? <img src={user.avatar} alt="Profile" /> : <span>{(user.name || 'SN').split(/\s+/).map(w => w[0]).slice(0, 2).join('')}</span>}<label>Change Profile Photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 5 * 1024 * 1024) { toast.error('Choose an image under 5 MB.'); return; } const reader = new FileReader(); reader.onload = () => setUser({ ...user, avatar: reader.result }); reader.readAsDataURL(file) }} /></label><small>JPG, PNG or WEBP (Max 5 MB)</small></div><form className="account-profile-form" onSubmit={async e => { e.preventDefault(); const f = e.currentTarget; try { setProfileBusy(true); const r = await api.put('/users/profile', { name: f.name.value, email: f.email.value, phone: f.phone.value, gender: f.gender.value, dateOfBirth: f.dateOfBirth.value, avatar: user.avatar || '' }); setUser(r.data); toast.success('Profile updated.') } catch (err) { toast.error(err.response?.data?.message || 'Unable to update profile.') } finally { setProfileBusy(false) } }}><label>Full Name<input name="name" defaultValue={user.name} required /></label><label>Email Address<input type="email" name="email" defaultValue={user.email} required /></label><label>Mobile Number<input name="phone" defaultValue={user.phone || ''} maxLength="10" pattern="[0-9]{10}" required /></label><label>Gender<select name="gender" defaultValue={user.gender || ''}><option value="">Select gender</option><option>Female</option><option>Male</option><option>Prefer not to say</option></select></label><label>Date of Birth<input type="date" name="dateOfBirth" defaultValue={user.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : ''} /></label><button className="my-account-solid-button" disabled={profileBusy}>{profileBusy ? 'Saving…' : 'Save Changes'}</button></form></section>;
  if (section === 'security') return <section className="my-account-panel account-extra"><h2>Security &amp; Settings</h2><p>Keep your ShopNest account safe and secure.</p><div className="account-security-block"><h3>Change Password</h3><form className="account-profile-form" onSubmit={async e => { e.preventDefault(); const f = e.currentTarget; if (f.newPassword.value !== f.confirmPassword.value) { toast.error('New passwords do not match.'); return; } if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/.test(f.newPassword.value)) { toast.error('Use 8+ characters with uppercase, lowercase, number and special character.'); return; } try { setPasswordBusy(true); await api.put('/users/password', { currentPassword: f.currentPassword.value, newPassword: f.newPassword.value }); f.reset(); toast.success('Password updated.') } catch (err) { toast.error(err.response?.data?.message || 'Unable to update password.') } finally { setPasswordBusy(false) } }}><label>Current Password<input type="password" name="currentPassword" autoComplete="current-password" required /></label><label>New Password<input type="password" name="newPassword" autoComplete="new-password" required /></label><label>Confirm New Password<input type="password" name="confirmPassword" autoComplete="new-password" required /></label><button className="my-account-solid-button" disabled={passwordBusy}>{passwordBusy ? 'Updating…' : 'Update Password'}</button></form><ul><li>At least 8 characters</li><li>Uppercase and lowercase letters</li><li>One number and one special character</li></ul></div><div className="account-security-block"><h3>Two-Factor Authentication</h3><p>Additional sign-in verification is not configured for this account.</p><button type="button" disabled title="A verified second factor must be configured before this can be enabled">Not available</button></div><div className="account-security-block"><h3>Active Sessions</h3><p>This browser session is active. Session tracking and remote sign-out are not configured.</p></div><div className="account-security-block"><h3>Account Privacy</h3><p>Contact support to request account data or account closure.</p><Link to="/contact">Contact Support</Link></div></section>;
  if (section === 'notifications') {
    const notices = orders.flatMap(o => [{ id: `${o._id}-order`, kind: 'Orders', title: `Your order ${o.status === 'Delivered' ? 'has been delivered' : `is ${String(o.status || 'processing').toLowerCase()}`}`, description: `Order #${o.orderId || o._id} · ${o.items?.map(i => i.name).join(', ') || 'Purchase'}`, date: o.updatedAt || o.createdAt }, { id: `${o._id}-payment`, kind: 'Payments', title: `Payment ${String(o.paymentStatus || 'pending').toLowerCase()}`, description: `${o.paymentMethod} for order #${o.orderId || o._id}`, date: o.updatedAt || o.createdAt }]).filter(n => n.title); const visible = notices.filter(n => noticeTab === 'All' || n.kind === noticeTab); const setRead = ids => { const next = [...new Set([...readNotices, ...ids])]; setReadNotices(next); localStorage.setItem(`sn-notices-${user.id || user._id}`, JSON.stringify(next)); }; return <section className="my-account-panel account-extra"><header className="account-extra-title"><div><h2>Notifications</h2><p>Stay updated with your orders and account activity.</p></div><button className="my-account-outline-button" onClick={() => setRead(notices.map(n => n.id))}>Mark All as Read</button></header><div className="account-filter-row">{['All', 'Orders', 'Payments', 'Offers', 'Account Updates'].map(x => <button className={noticeTab === x ? 'selected' : ''} key={x} onClick={() => setNoticeTab(x)}>{x}</button>)}</div>{visible.length ? visible.map(n => <article className="account-notice" key={n.id}><span className="my-account-panel-icon">{n.kind === 'Payments' ? <CreditCard /> : <Package />}</span><div><b>{n.title}</b><p>{n.description}</p><small>{n.date ? new Date(n.date).toLocaleString() : '—'}</small></div><button onClick={() => setRead([n.id])}>{readNotices.includes(n.id) ? 'Read' : 'Mark read'}</button></article>) : <p className="my-account-empty-note">No {noticeTab === 'All' ? '' : noticeTab.toLowerCase() + ' '}notifications yet.</p>}<div className="account-security-block"><h3>Notification Preferences</h3><p>Manage delivery preferences in your device and email account. Category preferences are not available in the current API.</p></div></section>;
  }
  return null;
}

function Profile() {
  const { user, setUser, logout } = useStore();
  const navigate = useNavigate();
  const { section: accountRouteSection } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const section = accountRouteSection || searchParams.get('section') || 'overview';
  const { wish } = useStore();
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [serverAddresses, setServerAddresses] = useState([]);
  const name = user?.name || 'ShopNest Customer';
  const email = user?.email || '';
  const initials = name.split(/\s+/).filter(Boolean).map(part => part[0]).join('').slice(0, 2).toUpperCase();
  const avatarUrl = user?.avatar || user?.profileImage || user?.photoURL || '';
  const addresses = serverAddresses;
  const totalSpent = orders.reduce((sum, order) => sum + Number(order.total || 0), 0);

  useEffect(() => {
    api.get('/orders/my-orders').then(response => setOrders(response.data || [])).catch(error => toast.error(error.response?.data?.message || 'Unable to load recent orders.')).finally(() => setOrdersLoading(false));
    api.get('/users/addresses').then(response => setServerAddresses(response.data || [])).catch(() => { });
  }, []);
  useEffect(() => {
    const page = document.querySelector('.my-account-page');
    if (!page) return;
    const elements = page.querySelectorAll('.my-account-reveal');
    if (!('IntersectionObserver' in window)) { elements.forEach(element => element.classList.add('is-visible')); return; }
    page.classList.add('my-account-motion-ready');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
    }), { threshold: .08, rootMargin: '0px 0px -4% 0px' });
    elements.forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [user]);

  const handleLogout = () => { const destination = user?.role === 'admin' ? '/admin/login' : '/'; logout(); toast.success('Logged out successfully!'); navigate(destination, { replace: true }); };
  const openProfileEditor = () => { if (accountRouteSection) navigate('/account/profile'); else setSearchParams({ section: 'profile' }); setEditing(true); };
  const goToSection = (id) => accountRouteSection
    ? navigate(id === 'overview' ? '/account' : `/account/${id}`)
    : setSearchParams({ section: id });
  const handleProfileUpdate = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const profileName = form.fullName.value.trim();
    const profileEmail = form.email.value.trim().toLowerCase();
    const mobile = form.mobile.value.trim();
    if (!profileName || !profileEmail || !mobile) { toast.error('Please fill in all profile details.'); return; }
    if (!/^\d{10}$/.test(mobile)) { toast.error('Please enter a valid 10-digit mobile number.'); return; }
    try { setSaving(true); const response = await api.put('/users/profile', { name: profileName, email: profileEmail, phone: mobile }); setUser(response.data); setEditing(false); toast.success('Profile updated successfully!'); }
    catch (error) { toast.error(error.response?.data?.message || 'Unable to update your profile. Please try again.'); }
    finally { setSaving(false); }
  };
  const securityNotice = (feature) => toast.info(`${feature} settings are not available yet.`);
  const formatAddress = address => [address.house || address.address, address.area || address.address2, [address.city, address.state, address.pincode].filter(Boolean).join(', ')].filter(Boolean).join(', ');

  if (!user) {
    return (
      <div className="wrap page empty">
        <h2>Please log in to view your profile</h2>
        <Link className="btn" to="/login">Login</Link>
      </div>
    );
  }

  return (
    <div className="wrap page my-account-page">
      <div className="breadcrumbs"><Link to="/">Home</Link> › My Account</div>
      <section className="my-account-hero my-account-reveal"><img src="/shop-banner-visual.png" alt="" /><div className="my-account-hero-copy"><h1>My <em>Account</em></h1><p>Manage your profile, orders, addresses, and account settings — all in one place.</p></div><Headphones className="my-account-hero-headphones" aria-hidden="true" /></section>

      <div className="my-account-layout">
        <aside className="my-account-sidebar my-account-reveal">
          <section className="my-account-user-card"><button className="my-account-avatar-edit" type="button" aria-label="Edit profile" onClick={openProfileEditor}>{avatarUrl && !avatarFailed ? <img src={avatarUrl} alt="" onError={() => setAvatarFailed(true)} /> : <span>{initials || 'SN'}</span>}<i><Edit size={13} /></i></button><b>{name}</b><small>{email}</small><button className="my-account-edit-icon" type="button" aria-label="Edit profile" onClick={openProfileEditor}><Edit size={14} /></button></section>
          <nav className="my-account-nav" aria-label="Account navigation">
            <button className={section === 'overview' ? 'active' : ''} type="button" onClick={() => goToSection('overview')}><HomeIcon /><span>Account Overview</span></button>
            <button className={section === 'orders' ? 'active' : ''} type="button" onClick={() => goToSection('orders')}><Package /><span>My Orders</span></button>
            <button className={section === 'wishlist' ? 'active' : ''} type="button" onClick={() => goToSection('wishlist')}><Heart /><span>Wishlist</span></button>
            <button className={section === 'addresses' ? 'active' : ''} type="button" onClick={() => goToSection('addresses')}><MapPin /><span>Saved Addresses</span></button>
            <button className={section === 'profile' ? 'active' : ''} type="button" onClick={() => goToSection('profile')}><User /><span>Profile Information</span></button>
            <button className={section === 'security' ? 'active' : ''} type="button" onClick={() => goToSection('security')}><Shield /><span>Security & Settings</span></button>
            <button className={section === 'notifications' ? 'active' : ''} type="button" onClick={() => goToSection('notifications')}><Bell /><span>Notifications</span></button>
            {user.role === 'admin' && <button type="button" onClick={() => navigate('/admin/dashboard')}><LayoutDashboard /><span>Admin Panel</span></button>}
            <button type="button" onClick={handleLogout}><LogOut /><span>Logout</span></button>
          </nav>
          <div className="my-account-sidebar-art"><img src="/shop-banner-visual.png" alt="ShopNest shopping bag and plant" /></div>
        </aside>

        <main className="my-account-main">
          {section === 'overview' ? <>
            <div className="my-account-overview-heading my-account-reveal"><div><span className="my-account-kicker">ACCOUNT OVERVIEW</span><h2>Hello, {name}</h2><p>Here's a quick snapshot of your account.</p></div><button className="my-account-outline-button" type="button" onClick={openProfileEditor}><Edit size={15} /> Edit Profile</button></div>
            <section className="my-account-stats my-account-reveal" aria-label="Account summary">
              {[[Package, String(orders.length), 'Total Orders'], [Heart, String(wish.length), 'Saved Items'], [MapPin, String(addresses.length), 'Saved Addresses'], [Wallet, money(totalSpent), 'Total Spent']].map(([Icon, value, label]) => <article className="my-account-stat" key={label}><Icon /><strong>{value}</strong><span>{label}</span></article>)}
            </section>

            <section className="my-account-panel my-account-recent-orders my-account-reveal" id="account-recent-orders"><div className="my-account-panel-heading"><div><h2>Recent Orders</h2>{orders.length > 0 && <p>Your latest purchases</p>}</div><Link to="/orders">View All Orders <ArrowRight size={15} /></Link></div>
              {ordersLoading ? <p className="my-account-empty-note">Loading your orders…</p> : orders.length ? orders.slice(0, 2).map(order => { const item = order.items?.[0]; const delivered = String(order.status || '').toLowerCase() === 'delivered'; return <article className="my-account-order-row" key={order._id}><div className="my-account-order-photo">{item?.image ? <img src={item.image} alt={item.name || 'Ordered product'} /> : <Package />}</div><div className="my-account-order-description"><b>{item?.name || `${order.items?.length || 0} items`}</b><small>Order #{order.orderId || order._id} <i /> Placed on {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</small><strong>{money(order.total || 0)}</strong></div><span className={`my-account-order-status ${delivered ? 'delivered' : 'in-progress'}`}><Truck size={14} />{order.status || 'Processing'}</span><Link className="my-account-order-link" to={`/orders/${order._id}`}>View Details</Link></article>; }) : <div className="my-account-empty-note">No orders yet. <Link to="/shop">Start shopping <ArrowRight size={13} /></Link></div>}
            </section>

            <div className="my-account-detail-grid my-account-reveal">
              <section className="my-account-panel my-account-profile-panel" id="account-profile-information"><div className="my-account-panel-heading"><div><h2><span className="my-account-panel-icon"><User /></span>Profile Information</h2><p>Update your personal details and contact information.</p></div>{!editing && <button type="button" className="my-account-text-action" onClick={() => setEditing(true)}>Edit</button>}</div>
                {editing ? <form className="my-account-profile-form" onSubmit={handleProfileUpdate}><label>Full Name<input name="fullName" defaultValue={name} autoComplete="name" required /></label><label>Email Address<input name="email" type="email" defaultValue={email} autoComplete="email" required /></label><label>Mobile<input name="mobile" type="tel" defaultValue={user.phone || user.mobile || ''} maxLength="10" autoComplete="tel" required /></label><div className="my-account-form-actions"><button type="button" className="my-account-cancel-button" onClick={() => setEditing(false)}>Cancel</button><button type="submit" className="my-account-solid-button" disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</button></div></form> : <dl className="my-account-profile-details"><div><dt>Full Name</dt><dd>{name}</dd></div><div><dt>Email</dt><dd>{email}</dd></div><div><dt>Mobile</dt><dd>{user.phone || user.mobile || 'Not added'}</dd></div></dl>}
              </section>

              <section className="my-account-panel my-account-address-panel"><div className="my-account-panel-heading"><div><h2><span className="my-account-panel-icon"><MapPin /></span>Saved Addresses</h2><p>Manage your delivery addresses for a faster checkout.</p></div></div>
                {addresses.length ? <div className="my-account-address-list">{addresses.slice(0, 2).map((address, index) => <article className="my-account-address-item" key={address.id || address._id || index}><span className="my-account-panel-icon"><HomeIcon /></span><div><div className="my-account-address-title"><b>{address.label || address.type || `Address ${index + 1}`}</b>{address.isDefault && <small>Default</small>}</div><p>{address.fullName || address.name || name}<br />{formatAddress(address)}</p></div></article>)}</div> : <p className="my-account-empty-note">No saved addresses yet.</p>}
                <Link className="my-account-add-address" to="/addresses"><Plus size={16} /> Manage Addresses</Link>
              </section>
            </div>

            <section className="my-account-panel my-account-security-panel my-account-reveal" id="account-security"><div className="my-account-panel-heading"><div><h2><span className="my-account-panel-icon"><ShieldCheck /></span>Security & Settings</h2><p>Keep your account safe and secure.</p></div></div><div className="my-account-security-grid">
              <article><LockKeyhole /><h3>Change Password</h3><p>Update your account password regularly.</p><button type="button" onClick={() => goToSection('security')}>Update</button></article>
              <article><Shield /><h3>Two-Factor Authentication</h3><p>Add an extra layer of security to your account.</p><button type="button" onClick={() => goToSection('security')}>Manage</button></article>
              <article id="account-notifications"><Bell /><h3>Notification Preferences</h3><p>Choose what updates and alerts you want to receive.</p><button type="button" onClick={() => goToSection('notifications')}>Manage</button></article>
              <article><UserCog /><h3>Account Privacy</h3><p>Control your data and privacy settings.</p><button type="button" onClick={() => goToSection('security')}>Manage</button></article>
            </div></section>
          </> : <AccountSection section={section} user={user} setUser={setUser} orders={orders} ordersLoading={ordersLoading} wish={wish} navigate={navigate} />}
        </main>
      </div>
    </div>
  );
}

// function AccountSide(){return <aside className="account-side"><div className="avatar">JD</div><b>John Doe</b><small>john@example.com</small>{[['My Profile','/profile'],['My Orders','/orders'],['My Wishlist','/wishlist'],['Addresses','#'],['Change Password','#']].map(x=><Link to={x[1]}>{x[0]}</Link>)}</aside>}

function AccountSide() {
  const { user } = useStore();

  const name = user?.name || "Customer";
  const email = user?.email || "";

  const initials = name
    .split(" ")
    .map(word => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <aside className="account-side">
      <div className="avatar">{initials}</div>

      <b>{name}</b>
      <small>{email}</small>

      {[
        ["My Profile", "/profile"],
        ["My Orders", "/orders"],
        ["My Wishlist", "/wishlist"],
        ["Addresses", "/addresses"],
        ["Change Password", "/profile?section=security"],
        ...(user?.role === "admin" ? [["Admin Panel", "/admin/dashboard"]] : [])
      ].map(x => (
        <Link key={x[0]} to={x[1]}>
          {x[0]}
        </Link>
      ))}
    </aside>
  );
}


function Addresses() {
  const { user } = useStore();

  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api.get("/users/addresses")
      .then((res) => {
        if (active) setAddresses(res.data || []);
      })
      .catch((error) => {
        if (active) toast.error(error.response?.data?.message || "Unable to load saved addresses.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [user?.id, user?._id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const form = e.target;

    const address = {
      fullName: form.fullName.value.trim(),
      mobile: form.mobile.value.trim(),
      house: form.house.value.trim(),
      area: form.area.value.trim(),
      city: form.city.value.trim(),
      state: form.state.value.trim(),
      pincode: form.pincode.value.trim(),
    };

    if (!/^\d{10}$/.test(address.mobile)) {
      toast.error("Enter a valid 10-digit mobile number.");
      return;
    }

    if (!/^\d{6}$/.test(address.pincode)) {
      toast.error("Enter a valid 6-digit pincode.");
      return;
    }

    try {
      setSaving(true);
      if (editingId) {
        const res = await api.put(`/users/addresses/${editingId}`, address);
        setAddresses(res.data || []);
        toast.success("Address updated successfully!");
      } else {
        const res = await api.post("/users/addresses", {
          ...address,
          isDefault: addresses.length === 0
        });
        setAddresses(res.data || []);
        toast.success("Address added successfully!");
      }
      setEditingId(null);
      form.reset();
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to save address.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (address) => {
    const id = address._id || address.id;
    setEditingId(id);

    const form = document.getElementById("address-form");

    Object.keys(address).forEach(key => {
      if (form.elements[key]) {
        form.elements[key].value = address[key] || "";
      }
    });

    form.scrollIntoView({ behavior: "smooth" });
  };

  const handleDelete = async (id) => {
    try {
      const res = await api.delete(`/users/addresses/${id}`);
      setAddresses(res.data || []);
      toast.success("Address deleted successfully!");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to delete address.");
    }
  };

  const makeDefault = async (id) => {
    try {
      const res = await api.put(`/users/addresses/${id}/default`);
      setAddresses(res.data || []);
      toast.success("Default address updated!");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to update default address.");
    }
  };

  if (!user) {
    return (
      <div className="wrap page empty">
        <h2>Please log in to manage your addresses</h2>
        <Link className="btn" to="/login">Login</Link>
      </div>
    );
  }

  return (
    <div className="wrap page account-layout">
      <AccountSide />

      <section className="account-content">
        <h2>My Addresses</h2>

        <form
          id="address-form"
          onSubmit={handleSubmit}
          className="form-grid"
        >
          <h3 className="wide">
            {editingId ? "Edit Address" : "Add New Address"}
          </h3>

          <label className="field">
            Full Name
            <input name="fullName" placeholder="Full Name" required />
          </label>

          <label className="field">
            Mobile Number
            <input name="mobile" placeholder="10-digit mobile number"
              maxLength="10" required />
          </label>

          <label className="field wide">
            House / Flat / Building
            <input name="house" placeholder="House / Flat / Building"
              required />
          </label>

          <label className="field wide">
            Area / Street
            <input name="area" placeholder="Area / Street" required />
          </label>

          <label className="field">
            City
            <input name="city" placeholder="City" required />
          </label>

          <label className="field">
            State
            <input name="state" placeholder="State" required />
          </label>

          <label className="field">
            Pincode
            <input name="pincode" placeholder="6-digit Pincode"
              maxLength="6" required />
          </label>

          <div className="wide">
            <button type="submit" className="btn">
              {editingId ? "Update Address" : "Save Address"}
            </button>

            {editingId && (
              <button
                type="button"
                className="btn"
                style={{ marginLeft: "10px" }}
                onClick={() => {
                  setEditingId(null);
                  document.getElementById("address-form").reset();
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <hr />

        <h3>Saved Addresses ({addresses.length})</h3>

        {loading ? (
          <p>Loading saved addresses…</p>
        ) : addresses.length === 0 ? (
          <p>No saved addresses yet. Add your first delivery address.</p>
        ) : (
          addresses.map(address => {
            const addrId = address._id || address.id;
            return (
              <div
                key={addrId}
                style={{
                  border: "1px solid #ddd",
                  borderRadius: "10px",
                  padding: "18px",
                  marginBottom: "15px"
                }}
              >
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "10px",
                  flexWrap: "wrap"
                }}>
                  <b>{address.fullName}</b>

                  {address.isDefault && (
                    <span className="status">Default Address</span>
                  )}
                </div>

                <p>{address.mobile}</p>
                <p>
                  {address.house}, {address.area ? `${address.area}, ` : ""}{address.city},
                  {address.state} - {address.pincode}
                </p>

                <button
                  type="button"
                  className="btn"
                  onClick={() => handleEdit(address)}
                >
                  Edit
                </button>

                <button
                  type="button"
                  className="btn"
                  style={{ marginLeft: "8px" }}
                  onClick={() => handleDelete(addrId)}
                >
                  Delete
                </button>

                {!address.isDefault && (
                  <button
                    type="button"
                    className="btn"
                    style={{ marginLeft: "8px" }}
                    onClick={() => makeDefault(addrId)}
                  >
                    Set as Default
                  </button>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}


// function Orders(){return <div className="wrap page account-layout"><AccountSide/><section className="account-content"><h2>My Orders</h2>{[products[0],products[2],products[1]].map((p,i)=><div className="order-line"><img src={p.image}/><div><b>Order #SN7845{i+2}</b><small>Placed on 20 Dec 2026</small><strong>{p.name}</strong></div><span className="status">{i===0?'Delivered':i===1?'Shipped':'Processing'}</span><Link className="btn btn-small" to={'/orders/SN7845'+(i+2)}>View Details</Link></div>)}</section></div>}

function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.get('/orders/my-orders').then(response => setOrders(response.data || [])).catch(error => toast.error(error.response?.data?.message || 'Unable to load your orders.')).finally(() => setLoading(false)); }, []);
  return (
    <div className="wrap page account-layout">
      <AccountSide />

      <section className="account-content">
        <h2>My Orders</h2>

        {loading ? <p>Loading orders…</p> : orders.length ? orders.map(order => <div className="order-line" key={order._id}><img src={order.items?.[0]?.image || ''} alt="" /><div><b>Order #{order.orderId || order._id}</b><small>{new Date(order.createdAt).toLocaleDateString()}</small><strong>{order.items?.length || 0} items · {money(order.total)}</strong></div><span className="status">{order.status}</span><Link className="btn btn-small" to={`/orders/${order._id}`}>View Details</Link></div>) : <div className="empty"><Package /><h3>No orders yet</h3><Link className="btn" to="/shop">Start Shopping</Link></div>}
      </section>
    </div>
  );
}

function OrderDetail() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [withdrawingWhatsApp, setWithdrawingWhatsApp] = useState(false);
  const withdrawWhatsApp = async () => { try { setWithdrawingWhatsApp(true); const { data } = await api.post('/whatsapp/withdraw'); toast.success(data.message); setOrder(current => ({ ...current, whatsappOptIn: false })); } catch (err) { toast.error(err.response?.data?.message || 'Could not withdraw WhatsApp updates.'); } finally { setWithdrawingWhatsApp(false); } };
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get(`/orders/${id}`)
      .then(response => { if (active) setOrder(response.data) })
      .catch(err => {
        if (!active) return;
        const msg = err.response?.data?.message || 'Unable to load this order.';
        setError(msg);
        toast.error(msg);
      })
      .finally(() => { if (active) setLoading(false) });
    return () => { active = false };
  }, [id]);
  if (loading) return <div className="wrap page"><p>Loading order…</p></div>;
  if (error || !order) return <div className="wrap page empty"><Package size={40} /><h2>Order unavailable</h2><p>{error || 'Order not found.'}</p><Link className="btn" to="/orders">Back to My Orders</Link></div>;
  return <div className="wrap page"><div className="breadcrumbs"><Link to="/orders">My Orders</Link> › {order.orderId || id}</div><h2>Order #{order.orderId || id}</h2><div className="summary narrow"><h3>Order Summary</h3>{order.items?.map((item, index) => <p key={index}>{item.name} × {item.quantity} — {money(item.price * item.quantity)}</p>)}<hr /><p>Subtotal: {money(order.subtotal)}</p>{Number(order.discount) > 0 && <p>Discount: − {money(order.discount)}</p>}<p>Delivery: {order.delivery ? money(order.delivery) : 'Free'}</p>{Number(order.tax) > 0 && <p>Tax (GST): {money(order.tax)}</p>}<p>Payment method: {order.paymentMethod} ({order.paymentStatus})</p><p>Shipping address: {order.shippingAddress?.name}, {order.shippingAddress?.address}, {order.shippingAddress?.city}, {order.shippingAddress?.state} {order.shippingAddress?.pincode}</p><b className="green">Status: {order.status}</b>{order.whatsappOptIn && <button className="btn btn-light" type="button" disabled={withdrawingWhatsApp} onClick={withdrawWhatsApp}>{withdrawingWhatsApp ? 'Updating?' : 'Withdraw WhatsApp order updates'}</button>}<hr /><b>Total: {money(order.total)}</b></div></div>;
}
function Wishlist({ embedded = false }) {
  const { wish, setWish, setCart, cart, user, catalog } = useStore();
  const [sortBy, setSortBy] = useState('recent');
  const [quantities, setQuantities] = useState({});
  const [inventory, setInventory] = useState([]);
  const [stockLoading, setStockLoading] = useState(true);

  useEffect(() => {
    api.get('/products').then(response => setInventory(response.data || [])).catch(() => { }).finally(() => setStockLoading(false));
  }, []);
  useEffect(() => {
    if (!user) return;
    api.get('/wishlist').then(response => {
      const remoteProducts = (response.data?.products || []).map(item => {
        const base = catalog.find(product => product.id === String(item._id));
        return { ...normalizeProduct(item), ...base, id: String(item._id), _id: String(item._id), image: item.images?.[0] || item.image || base?.image, reviews: item.reviewCount ?? base?.reviews ?? 0 };
      });
      if (remoteProducts.length) setWish(current => {
        const unique = new Map();
        [...current, ...remoteProducts].forEach(product => unique.set(String(product.id || product._id), product));
        return [...unique.values()];
      });
    }).catch(() => { });
  }, [setWish, user?.id, user?._id, catalog]);
  useEffect(() => {
    const page = document.querySelector('.wishlist-page');
    if (!page) return;
    const elements = page.querySelectorAll('.wishlist-reveal');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      elements.forEach(element => element.classList.add('is-visible'));
      return;
    }
    page.classList.add('wishlist-motion-ready');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
    }), { threshold: .08, rootMargin: '0px 0px -4% 0px' });
    elements.forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [wish.length]);

  const getInventoryItem = product => inventory.find(item => (product._id && String(item._id) === String(product._id)) || item.name?.trim().toLowerCase() === product.name?.trim().toLowerCase());
  const sortedWish = [...wish].sort((a, b) => {
    const stockA = getInventoryItem(a), stockB = getInventoryItem(b);
    if (sortBy === 'price-asc') return Number(stockA?.price ?? a.price) - Number(stockB?.price ?? b.price);
    if (sortBy === 'price-desc') return Number(stockB?.price ?? b.price) - Number(stockA?.price ?? a.price);
    if (sortBy === 'rating') return Number(stockB?.rating ?? b.rating) - Number(stockA?.rating ?? a.rating);
    if (sortBy === 'name') return String(a.name).localeCompare(String(b.name));
    return 0;
  });
  if (sortBy === 'recent') sortedWish.reverse();

  const removeFromWishlist = product => {
    setWish(current => current.filter(item => String(item._id || item.id) !== String(product._id || product.id)));
    if (product._id && /^[0-9a-f]{24}$/i.test(String(product._id))) api.post(`/wishlist/${product._id}`).catch(() => { });
  };
  const changeQuantity = (productId, delta, stock) => setQuantities(current => {
    const currentQuantity = current[productId] || 1;
    return { ...current, [productId]: Math.max(1, Math.min(Number.isFinite(stock) ? Math.max(stock, 1) : 99, currentQuantity + delta)) };
  });
  const addQuantityToCart = (product, stock) => {
    const id = String(product.id || product._id);
    const quantity = quantities[id] || 1;
    const existing = cart.find(item => String(item.id || item._id) === id);
    const remaining = Number.isFinite(stock) ? Math.max(0, stock - (existing?.qty || 0)) : quantity;
    if (remaining === 0) { toast.error('This item is out of stock.'); return; }
    const amount = Math.min(quantity, remaining);
    setCart(current => {
      const match = current.find(item => String(item.id || item._id) === id);
      return match ? current.map(item => String(item.id || item._id) === id ? { ...item, qty: item.qty + amount } : item) : [...current, { ...product, qty: amount }];
    });
    toast.success(`${amount} ${product.name} added to cart.`);
    if (amount < quantity) toast.info(`Only ${remaining} more available.`);
  };
  return <div className={`wishlist-page${embedded ? ' account-wishlist-embedded' : ''}`}>
    {embedded && <header className="account-wishlist-heading"><h1>Wishlist</h1></header>}
    {!embedded && <section className="wishlist-hero wishlist-reveal">
      <img className="wishlist-hero-art" src="/shop-banner-visual.png" alt="ShopNest shopping bag, wrapped gift and green plant" />
      <div className="wishlist-hero-shade" />
      <div className="wishlist-hero-inner wrap">
        <div className="wishlist-breadcrumb"><Link to="/">Home</Link><ChevronRight size={14} /><span>Wishlist</span></div>
        <div className="wishlist-hero-copy"><h1>My Wishlist <Heart aria-hidden="true" /></h1><p>Your saved products in one place.</p><span>Keep track of what you love and add them to your cart anytime.</span></div>
      </div>
    </section>}

    <section className={`wishlist-products${embedded ? ' account-wishlist-products' : ' wrap'}`}>
      <div className="wishlist-section-heading wishlist-reveal"><h2>Saved Products ({wish.length})</h2><label>Sort by:<select value={sortBy} onChange={event => setSortBy(event.target.value)} aria-label="Sort saved products"><option value="recent">Recently Added</option><option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option><option value="rating">Highest Rated</option><option value="name">Name: A to Z</option></select></label></div>
      {wish.length ? <div className="wishlist-grid">{sortedWish.map(product => {
        const live = getInventoryItem(product);
        const item = { ...product, ...(live ? { price: live.price, oldPrice: live.oldPrice ?? product.oldPrice, rating: live.rating ?? product.rating, reviews: live.reviewCount ?? product.reviews, stock: live.stock, image: live.images?.[0] || product.image } : {}) };
        const stock = Number.isFinite(Number(item.stock)) && item.stock !== undefined ? Number(item.stock) : null;
        const id = String(item.id || item._id);
        const quantity = quantities[id] || 1;
        const discount = item.oldPrice && item.oldPrice > item.price ? Math.round((1 - item.price / item.oldPrice) * 100) : 0;
        return <article className="wishlist-card wishlist-reveal" key={String(item._id || item.id)}>
          <div className="wishlist-card-image"><Link to={`/product/${item.id}`} aria-label={`View ${item.name}`}><img src={item.image} alt={item.name} /></Link>{discount > 0 && <span className="wishlist-discount">{discount}% OFF</span>}<button className="wishlist-heart" type="button" onClick={() => removeFromWishlist(item)} aria-label={`Remove ${item.name} from wishlist`}><Heart size={18} fill="currentColor" /></button></div>
          <div className="wishlist-card-info"><Link className="wishlist-product-name" to={`/product/${item.id}`}>{item.name}</Link><div className="wishlist-rating"><Star size={15} fill="currentColor" /><b>{Number(item.rating || 0).toFixed(1)}</b><small>({item.reviews || 0} Reviews)</small></div><div className="wishlist-prices"><strong>{money(item.price)}</strong>{item.oldPrice > item.price && <del>{money(item.oldPrice)}</del>}</div><div className={`wishlist-stock ${stock === 0 ? 'out-of-stock' : stock === null ? 'unknown-stock' : ''}`}><i />{stock === null ? (stockLoading ? 'Checking stock' : 'Stock status unavailable') : stock === 0 ? 'Out of Stock' : `${stock} In Stock`}</div><div className="wishlist-card-actions"><div className="wishlist-quantity" aria-label={`Quantity ${quantity}`}><button type="button" onClick={() => changeQuantity(id, -1, stock)} aria-label="Decrease quantity"><Minus size={13} /></button><b>{quantity}</b><button type="button" onClick={() => changeQuantity(id, 1, stock)} aria-label="Increase quantity" disabled={stock === 0 || (stock !== null && quantity >= stock)}><Plus size={13} /></button></div><button className="wishlist-add-button" type="button" onClick={() => addQuantityToCart(item, stock)} disabled={stock === 0}><ShoppingCart size={15} /><span>Add to Cart</span></button></div></div>
        </article>;
      })}</div> : <div className="wishlist-empty"><span><Heart size={32} /></span><h3>Your wishlist is empty</h3><p>Save the products you love and find them here whenever you’re ready.</p><Link to="/shop" className="btn">Explore Products <ArrowRight size={15} /></Link></div>}
    </section>
    {!embedded && <section className="wishlist-benefits wrap service-strip wishlist-reveal"><div><Truck /><span><b>Free Delivery</b><small>On orders above ₹999</small></span></div><div><ShieldCheck /><span><b>Secure Payments</b><small>100% safe & secure</small></span></div><div><RotateCcw /><span><b>Easy Returns</b><small>7-day return policy</small></span></div><div><Phone /><span><b>24/7 Support</b><small>Always here to help</small></span></div></section>}
  </div>;
}
// function About(){return <div className="wrap page"><div className="breadcrumbs">Home › About Us</div><div className="about-grid"><div><span className="eyebrow">OUR STORY</span><h1>About ShopNest</h1><p>ShopNest is your destination for thoughtful finds and everyday essentials. We bring together quality products, a delightful shopping experience and service you can count on.</p><p>Our mission is to make discovering and buying the things you love simple, inspiring and secure.</p><div className="benefits"><span><Package/> Wide Range of Products</span><span><ShieldCheck/> Quality Assured</span><span><Truck/> Fast Delivery</span></div></div><img src="https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=1000"/></div></div>}

function About() {
  useEffect(() => {
    const revealItems = document.querySelectorAll('.about-page .about-reveal');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') { revealItems.forEach(item => item.classList.add('is-visible')); return; }
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
    }), { threshold: .14 });
    revealItems.forEach(item => observer.observe(item));
    return () => observer.disconnect();
  }, []);
  // Replace these reference-layout placeholders with verified store metrics when available.
  const stats = [[Users, '100K+', 'Happy Customers'], [Package, '50K+', 'Products'], [Truck, '10K+', 'Orders Delivered'], [Star, '4.8/5', 'Customer Rating']];
  const storyBenefits = [[Gem, 'Quality', 'Products'], [ShieldCheck, 'Secure', 'Shopping'], [Truck, 'Fast', 'Delivery'], [Headset, 'Dedicated', 'Support']];
  const values = [[Handshake, 'Customer First', 'Your satisfaction is our priority.'], [BadgeCheck, 'Quality Assurance', 'Carefully selected and reliable products.'], [Leaf, 'Trust & Transparency', 'Honest pricing and secure transactions.'], [Users, 'Continuous Improvement', 'Always enhancing your shopping experience.']];
  return (
    <div className="wrap page about-page">
      <section className="about-hero" aria-label="About ShopNest">
        <div className="about-hero-visual"><img className="about-hero-art" src="/images/Warm%20Lifestyle%20Essentials%20Still%20Life.png" alt="Laptop, smartphone, headphones, handbag, sneakers, perfume and folded clothing in a warm lifestyle arrangement" /></div>
        <div className="about-hero-copy"><span className="about-eyebrow">ABOUT US</span><h1>Your Trusted<br /><em>Shopping Partner</em></h1><p>At ShopNest, we make online shopping simple, safe and enjoyable with a wide range of quality products at the best prices.</p><Link className="btn about-hero-button" to="/shop">Explore Our Store <ArrowRight size={16} /></Link></div>
      </section>

      <section className="about-story about-reveal" aria-labelledby="about-story-title">
        <img className="about-story-image" src="/about-story-laptop.jpg" alt="Laptop with an online shopping page and a miniature cart on a bright desk" />
        <div className="about-story-copy"><span className="about-title-rule" /><h2 id="about-story-title">Our Story</h2><p>ShopNest was founded with a simple vision — to bring a seamless and trustworthy online shopping experience for everyone. From fashion and electronics to home essentials, we curate quality products that fit your lifestyle and budget.</p>
          <div className="about-story-benefits">{storyBenefits.map(([Icon, title, subtitle]) => <div className="about-story-benefit" key={title}><span><Icon /></span><b>{title}<br />{subtitle}</b></div>)}</div>
        </div>
      </section>

      <section className="about-stats about-reveal" aria-label="ShopNest at a glance">{stats.map(([Icon, value, label]) => <div className="about-stat" key={label}><Icon /><div><strong>{value}</strong><span>{label}</span></div></div>)}</section>

      <section className="about-purpose-grid" aria-label="Our mission and vision">
        <article className="about-purpose-card about-reveal"><span className="about-purpose-icon"><Target /></span><div><h2>Our Mission</h2><p>To make online shopping accessible, affordable and delightful for everyone by offering a wide range of quality products, great value and exceptional service.</p></div></article>
        <article className="about-purpose-card about-reveal"><span className="about-purpose-icon"><Eye /></span><div><h2>Our Vision</h2><p>To become a leading and most trusted e-commerce brand, known for customer satisfaction, product quality and a seamless shopping experience.</p></div></article>
      </section>

      <section className="about-values-section about-reveal" aria-labelledby="about-values-title"><div className="about-values-heading"><span /><h2 id="about-values-title">Our Values</h2><span /></div><div className="about-values-grid">{values.map(([Icon, title, description]) => <article className="about-value" key={title}><span className="about-value-icon"><Icon /></span><h3>{title}</h3><p>{description}</p></article>)}</div></section>
    </div>
  );
}

function Contact() {
  const [sending, setSending] = useState(false);
  const submitMessage = async event => {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    const payload = {
      name: form.name.value.trim(),
      email: form.email.value.trim(),
      subject: form.subject.value.trim(),
      message: form.message.value.trim()
    };
    try {
      setSending(true);
      await api.post('/contact', payload);
      toast.success('Message sent successfully');
      form.reset();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send your message. Please try again.');
    } finally {
      setSending(false);
    }
  };
  const benefits = [
    [Truck, 'Fast & Reliable Support', "We're always here for you."],
    [ShieldCheck, 'Secure & Trusted', 'Your data is safe with us.'],
    [RotateCcw, 'Quick Resolution', 'Most queries resolved within 24 hours.'],
    [Users, 'Customer First', 'Your satisfaction is our priority.']
  ];
  const socialLinks = [
    [Instagram, 'Instagram', 'https://www.instagram.com/'],
    [Facebook, 'Facebook', 'https://www.facebook.com/'],
    [Youtube, 'YouTube', 'https://www.youtube.com/'],
    [X, 'X', 'https://x.com/'],
    [Linkedin, 'LinkedIn', 'https://www.linkedin.com/']
  ];
  return <div className="wrap page contact-page">
    <section className="contact-hero">
      <div className="contact-hero-copy">
        <span className="contact-eyebrow">GET IN TOUCH</span>
        <h1>Contact Us</h1>
        <p>We're here to help! Reach out to us for any queries, support or feedback.</p>
        <div className="contact-hero-details" aria-label="ShopNest contact information">
          <a className="contact-hero-detail" href="tel:+919876543210">
            <span className="contact-hero-detail-icon"><Phone aria-hidden="true" /></span>
            <span><b>Call Us</b><small>+91 98765 43210</small></span>
          </a>
          <a className="contact-hero-detail" href="mailto:info@shopnest.in">
            <span className="contact-hero-detail-icon"><Mail aria-hidden="true" /></span>
            <span><b>Email Us</b><small>info@shopnest.in</small></span>
          </a>
          <a className="contact-hero-detail" href="https://www.google.com/maps/search/?api=1&query=Kalaburagi+Karnataka" target="_blank" rel="noreferrer">
            <span className="contact-hero-detail-icon"><MapPin aria-hidden="true" /></span>
            <span><b>Visit Us</b><small>Kalaburagi, Karnataka</small></span>
          </a>
        </div>
      </div>
      <div className="contact-hero-media"><img src="/Smiling%20Customer%20Support%20Professional%20at%20Work.png" alt="Smiling customer-support representative wearing a headset at her laptop" /></div>
    </section>
    <section className="contact-layout" aria-label="Contact ShopNest">
      <form className="contact-card contact-message-card" onSubmit={submitMessage}>
        <div className="contact-card-heading"><span className="contact-eyebrow">WE'D LOVE TO HEAR FROM YOU</span><h2>Send Us a Message</h2><p>Have a question, suggestion or need support? Fill out the form below.</p></div>
        <div className="contact-form-grid">
          <label className="contact-field"><span>Full Name <i aria-hidden="true">*</i></span><input name="name" type="text" placeholder="Your full name" autoComplete="name" required /></label>
          <label className="contact-field"><span>Email Address <i aria-hidden="true">*</i></span><input name="email" type="email" placeholder="you@example.com" autoComplete="email" required /></label>
          <label className="contact-field contact-field-wide"><span>Subject <i aria-hidden="true">*</i></span><select name="subject" defaultValue="" required><option value="" disabled>Select a subject</option><option>Order Support</option><option>Product Inquiry</option><option>Returns & Refunds</option><option>Feedback</option><option>Other</option></select></label>
          <label className="contact-field contact-field-wide"><span>Message <i aria-hidden="true">*</i></span><textarea name="message" placeholder="How can we help you?" rows="6" required /></label>
        </div>
        <button className="btn contact-submit" type="submit" disabled={sending}>{sending ? 'Sending...' : 'Send Message'} <Send size={16} /></button>
      </form>
      <aside className="contact-aside">
        <section className="contact-card contact-support-card"><span className="contact-eyebrow">HERE FOR YOU</span><h2>Customer Support</h2>
          <div className="contact-info-row"><span className="contact-info-icon"><Headset /></span><div><h3>Customer Support</h3><p>We're available 7 days a week.</p><a href="tel:+919876543210">+91 98765 43210</a></div></div>
          <div className="contact-info-row"><span className="contact-info-icon"><Mail /></span><div><h3>Email Us</h3><p>Get a response within 24 hours.</p><a href="mailto:support@shopnest.in">support@shopnest.in</a></div></div>
          <div className="contact-info-row"><span className="contact-info-icon"><MapPin /></span><div><h3>Our Office</h3><p>BeingMash Services Private Limited,<br />Kalaburagi – 585102, Karnataka, India.</p><a className="contact-map-link" href="https://www.google.com/maps/search/?api=1&query=BeingMash+Services+Private+Limited+Kalaburagi+585102+Karnataka+India" target="_blank" rel="noreferrer">View on Map <ArrowUpRight size={14} /></a></div></div>
        </section>
        <section className="contact-card contact-social-card"><div><h2>Connect With Us</h2><p>Follow us for the latest updates, offers and new arrivals.</p></div><div className="contact-social-links">{socialLinks.map(([Icon, label, url]) => <a key={label} className={'contact-social-link contact-social-' + label.toLowerCase()} href={url} aria-label={label} title={label} target="_blank" rel="noreferrer"><Icon size={18} /></a>)}</div></section>
      </aside>
    </section>
    <section className="contact-benefits" aria-label="ShopNest service benefits">{benefits.map(([Icon, title, description]) => <div className="contact-benefit" key={title}><span className="contact-benefit-icon"><Icon /></span><div><h3>{title}</h3><p>{description}</p></div></div>)}</section>
  </div>;
}
function PolicyPage({ title, description, sections }) {
  return (
    <div className="wrap page">
      <div className="breadcrumbs">
        <Link to="/">Home</Link> › Policies › {title}
      </div>

      <div className="policy-page">
        <h1>{title}</h1>
        <p>{description}</p>

        {sections.map((section, index) => (
          <section key={index}>
            <h3>{section.heading}</h3>
            <p>{section.content}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
export default App;



