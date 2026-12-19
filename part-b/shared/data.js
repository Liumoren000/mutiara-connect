/* Fictional scenarios for a CMT322 Part A simulation, not official notices. */
window.MutiaraData = {
  areas: ['George Town', 'Gelugor', 'Sungai Nibong', 'Bayan Lepas'],
  categories: ['Noise', 'Dust & cleanliness', 'Road closure', 'Pedestrian safety', 'Business access', 'Other'],
  stages: ['Submitted', 'Under review', 'In progress', 'Resolved'],
  zones: [
    {id:'town',name:'George Town / Komtar',area:'George Town',status:'Survey works',impact:'Low',x:53,y:20,lat:5.414,lon:100.33,description:'Demonstration roadside survey area around central George Town. Business entrances stay open.'},
    {id:'gelugor',name:'Gelugor',area:'Gelugor',status:'Pedestrian routing',impact:'Moderate',x:51,y:37,lat:5.373,lon:100.314,description:'Demonstration protected pedestrian route beside a fenced survey frontage.'},
    {id:'nibong',name:'Sungai Nibong',area:'Sungai Nibong',status:'Site preparation',impact:'Moderate',x:47,y:54,lat:5.347,lon:100.30,description:'Demonstration daytime preparation with temporary pedestrian routing and delivery marshals.'},
    {id:'bayan',name:'Bayan Lepas',area:'Bayan Lepas',status:'Utility investigation',impact:'High',x:35,y:79,lat:5.30,lon:100.27,description:'Demonstration overnight lane restriction. Follow locally signed diversions; business access stays open.'}
  ]
};
