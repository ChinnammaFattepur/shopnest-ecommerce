export const products = [
 {id:'p1',name:'Smart Watch Pro',category:'Electronics',price:3999,oldPrice:4999,rating:4.8,reviews:120,image:'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800',tag:'27% OFF',isNew:true,description:'A feature-packed smartwatch with health tracking, fitness modes, notifications and a long-lasting battery.',colors:['#252525','#879b72','#d9d1c5']},
 {id:'p2',name:'Wireless Earbuds',category:'Electronics',price:1699,oldPrice:2199,rating:4.7,reviews:201,image:'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=800',tag:'22% OFF',isNew:true,description:'Enjoy clear sound, comfortable fit and reliable wireless connectivity throughout your day.'},
 {id:'p3',name:"Men's Hoodie",category:'Fashion',price:1399,oldPrice:1999,rating:4.6,reviews:89,image:'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800',tag:'30% OFF',description:'A soft everyday hoodie with a relaxed fit and premium feel.'},
 {id:'p4',name:'Canvas Sneakers',category:'Fashion',price:2249,oldPrice:2799,rating:4.5,reviews:64,image:'https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?w=800',tag:'20% OFF'},
 {id:'p5',name:'Everyday Backpack',category:'Accessories',price:1899,oldPrice:2499,rating:4.4,reviews:73,image:'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800',tag:'24% OFF',isNew:true},
 {id:'p6',name:'Insulated Bottle',category:'Home & Living',price:799,oldPrice:999,rating:4.5,reviews:52,image:'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=800',tag:'20% OFF'},
 {id:'p7',name:'Classic Sunglasses',category:'Accessories',price:1299,oldPrice:1699,rating:4.3,reviews:41,image:'https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=800',tag:'23% OFF'},
 {id:'p8',name:'Ceramic Table Lamp',category:'Home & Living',price:1499,oldPrice:1899,rating:4.6,reviews:38,image:'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=800',tag:'21% OFF'},
 {id:'p9',name:'Daily Care Set',category:'Beauty & Care',price:999,oldPrice:1299,rating:4.4,reviews:56,image:'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=800',tag:'23% OFF'},
 {id:'p10',name:'Yoga Mat',category:'Sports & Fitness',price:1199,oldPrice:1499,rating:4.7,reviews:92,image:'https://images.unsplash.com/photo-1592432678016-e910b452f9a2?w=800',tag:'20% OFF'}
];

export const categories=[['Fashion','https://images.unsplash.com/photo-1483985988355-763728e1935b?w=500'],['Electronics','https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500'],['Home & Living','https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=500'],['Beauty & Care','https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=500'],['Sports & Fitness','https://images.unsplash.com/photo-1518611012118-696072aa579a?w=500'],['Accessories','https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500']];

export const money = n => '₹' + Number(n || 0).toLocaleString('en-IN');

export function normalizeProduct(p) {
  if (!p) return null;
  const id = p._id || p.id;
  const price = Number(p.price || 0);
  const oldPrice = p.oldPrice ? Number(p.oldPrice) : 0;
  const discountPct = oldPrice > price ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
  const categoryName = typeof p.category === 'object' && p.category !== null
    ? p.category.name
    : (p.category || 'General');
  const categoryId = typeof p.category === 'object' && p.category !== null
    ? p.category._id
    : (p.categoryId || '');
  const images = Array.isArray(p.images) && p.images.length
    ? p.images
    : (p.image ? [p.image] : []);

  return {
    ...p,
    id,
    _id: id,
    category: categoryName,
    categoryId,
    image: images[0] || '',
    images,
    price,
    oldPrice,
    rating: Number(p.rating ?? 4.5),
    reviews: Number(p.reviewCount ?? p.reviews ?? 0),
    stock: Number(p.stock ?? 0),
    isNew: Boolean(p.isNew ?? p.featured),
    bestSeller: Boolean(p.bestSeller),
    tag: p.tag || (discountPct > 0 ? `${discountPct}% OFF` : (p.featured ? 'New' : 'Popular'))
  };
}

export function normalizeCategory(c) {
  if (!c) return null;
  return {
    ...c,
    id: c._id || c.id,
    _id: c._id || c.id,
    name: c.name,
    image: c.image || 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=500',
    description: c.description || '',
    productCount: Number(c.productCount ?? 0)
  };
}
