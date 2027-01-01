export const facilities: [string,string,string,string,string,[string,number|null][]][]=[
['Hospital','Palm Court Hospital','Yaba','22 Sample Crescent','24 hours',[['Emergency care',null],['Ultrasound',15000],['General consultation',8000]]],
['Lab','Lagoon Pathology','Surulere','3 Example Close','Mon–Sat · 8am–6pm',[['Blood count',4500],['Malaria test',2500]]],
['Pharmacy','Willow Bridge Pharmacy','Yaba','7 Sample Lane','Daily · 8am–9pm',[['Prescription dispensing',null],['Medication review',3000]]],
['Clinic','Orchid Family Clinic','Ikeja','1 Example Road','Mon–Fri · 9am–5pm',[['General consultation',6000],['Antenatal care',null]]]]

export function findCare(query:string,category:string){
 const terms=query.trim().toLowerCase().split(/\s+/)
 return facilities.filter(([type,name,area,address,,services])=>{
  const text=[type,name,area,address,...services.map(([label])=>label)].join(' ').toLowerCase()
  return (category==='All'||category===type)&&terms.every(term=>text.includes(term))
 })
}
