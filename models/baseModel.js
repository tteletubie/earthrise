const db = require('../database/connection');

// Base model: inheritance root that centralizes database access for derived models.
class BaseModel {
    static #database = db;

  // Encapsulates the Better-SQLite3 connection used by every model.
    static getDatabase() {
        return BaseModel.#database;
    }

    static prepare(sql) {
        return BaseModel.#database.prepare(sql);
    }

    static transaction(callback) {
        return BaseModel.#database.transaction(callback);
    }
}

module.exports = BaseModel;
