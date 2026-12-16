# Schema tools

`validate.py` validates MERIT config files against `../merit-config.schema.json`, then runs the two checks JSON Schema cannot express: every `{"rid": n}` pointer resolves to an entry in `references`, and the entry's class belongs to the family the field declares (`x-ref-base` on the field, `x-bases` on the class).

    pip install jsonschema
    python3 validate.py ../merit-config.schema.json task.txt [more.txt ...] [--summary]

It strips the `New Task Data` header line itself. A builder validating with ajv covers the schema half only; port the rid checks if the builder needs them.

The schema was generated from the Unity codebase (Unity-Cognitive-Task-Creator, main 7af4d43e) by walking every serialized class and checked against 20 real config files. Negative controls (a wrong namespace string, a dangling rid, a pointer into the wrong family, a wrong type) each fail as expected.
