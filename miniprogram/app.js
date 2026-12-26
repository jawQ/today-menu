const store = require('./utils/store')
const cloud = require('./utils/cloud')

App({
  onLaunch() { store.listen(cloud.schedule) },
  onShow() { cloud.sync() }
})
