sudo docker exec -it mongodb mongosh -u admin -p devpassword --authenticationDatabase admin

MONGODB_URI=mongodb://admin:devpassword@localhost:27017/my_database?authSource=admin