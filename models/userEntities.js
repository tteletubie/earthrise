// Encapsulation and polymorphism: private state and overridable behavior by user type.
class Person {
  #id;
  #name;
  #lastName;
  #gradeId;

  constructor({ id_usuario, nombre, apellido_paterno, id_grado }) {
    this.#id = id_usuario == null ? null : Number(id_usuario);
    this.#name = nombre?.trim() || '';
    this.#lastName = apellido_paterno?.trim() || '';
    this.#gradeId = id_grado == null ? null : Number(id_grado);
  }

  getId() {
    return this.#id;
  }

  getName() {
    return this.#name;
  }

  getLastName() {
    return this.#lastName;
  }

  getGradeId() {
    return this.#gradeId;
  }

  getFullName() {
    return `${this.#name} ${this.#lastName}`.trim();
  }

  // Polymorphic method: derived user classes customize the displayed role.
  getRole() {
    return 'Usuario';
  }

  toPlainObject() {
    return {
      id_usuario: this.#id,
      nombre: this.#name,
      apellido_paterno: this.#lastName,
      id_grado: this.#gradeId,
      rol: this.getRole()
    };
  }
}

class Teacher extends Person {
  getRole() {
    return 'Maestro';
  }
}

class SystemUser extends Person {
  getRole() {
    return 'Usuario del sistema';
  }
}

module.exports = { Person, Teacher, SystemUser };
