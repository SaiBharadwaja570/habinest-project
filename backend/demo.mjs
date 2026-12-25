import { MongoMemoryServer } from 'mongodb-memory-server'
import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
const server = await MongoMemoryServer.create()
for(const kind of ['USER','LISTING','VISIT']) process.env[kind+'_MONGO_URL']=server.getUri(kind.toLowerCase())
for(const kind of ['ACCESS','REFRESH']) process.env[kind+'_TOKEN_SECRET']=randomBytes(32).toString('hex')
process.env.LOCAL_DEMO='1'
mkdirSync('public/temp',{recursive:true})
const {default:app}=await import('./app.js')
const {Listings}=await import('./src/models/listings.models.js')
const homes=[
 ['Neem House','Madhapur',7200,'Double','Women',78.39,17.45],
 ['Lakeview Rooms','Madhapur',6500,'Double','Gents',78.38,17.44],
 ['Orchid Court','Gachibowli',10500,'Single','Women',78.35,17.44],
 ['Palm Grove','Kondapur',5600,'Triple','Coliving',78.36,17.46],
 ['Olive House','Gachibowli',7900,'Double','Coliving',78.34,17.43],
 ['Cedar Place','Kondapur',9200,'Single','Gents',78.35,17.47],
 ['Iris Nest','Madhapur',4800,'Triple','Women',78.395,17.449],
 ['Terrace House','Hitech City',8500,'Double','Coliving',78.375,17.448]]
await Listings.insertMany(homes.map(([name,area,priceRange,sharingType,gender,x,y],i)=>({
 _id:(i+1).toString().padStart(24,'0'), name,address:area+', Hyderabad',priceRange,sharingType,gender,
 photo:'/'+(i<4?'p':'s')+(i%4+1)+'.jpg',location:{type:'Point',coordinates:[x,y]}})))
app.listen(Number(process.env.DEMO_PORT || 8111),'127.0.0.1',()=>console.log('Demo API ready'))

