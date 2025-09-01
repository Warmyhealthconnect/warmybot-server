const mongoose=require('mongoose')

mongoose.connect(process.env.DB)
  .then(res => {
    console.log('Server connected to database')
  })
  .catch(err => {
    console.log(err)
  })
