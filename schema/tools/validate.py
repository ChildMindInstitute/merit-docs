"""Validate MERIT config files against merit-config.schema.json, plus the rid checks JSON Schema cannot express.
usage: validate.py SCHEMA FILE... [--summary]"""
import json, sys, collections
from jsonschema import Draft202012Validator
args = [a for a in sys.argv[1:] if not a.startswith("--")]
schema = json.load(open(args[0])); V = Draft202012Validator(schema)
defs = schema["$defs"]
# class -> its base chain, from x-unity-type defs' descriptions is not available; use x-bases if present
bases = {n: set(d.get("x-bases", [])) | {n} for n, d in defs.items()}
def records(text):
    return [r for r in text.split("New Task Data") if r.strip()]
def ptrs(node, schema_node, path, out):
    """walk data alongside schema to find rid pointers and their declared x-ref-base"""
    if isinstance(schema_node, dict) and "$ref" in schema_node:
        schema_node = {**defs[schema_node["$ref"].split("/")[-1]], **{k: v for k, v in schema_node.items() if k != "$ref"}}
    if not isinstance(schema_node, dict): return
    base = schema_node.get("x-ref-base")
    if base and isinstance(node, dict) and "rid" in node: out.append((path, node["rid"], base)); return
    if base and isinstance(node, list):
        for i, x in enumerate(node):
            if isinstance(x, dict) and "rid" in x: out.append((f"{path}[{i}]", x["rid"], base))
        return
    if isinstance(node, dict):
        for k, v in node.items():
            sub = (schema_node.get("properties") or {}).get(k)
            if sub is not None: ptrs(v, sub, f"{path}.{k}", out)
    elif isinstance(node, list) and "items" in schema_node:
        for i, x in enumerate(node): ptrs(x, schema_node["items"], f"{path}[{i}]", out)
tally = collections.Counter(); per_file = {}
for f in args[1:]:
    errs = []
    for rec in records(open(f, encoding="utf-8-sig").read()):
        d = json.loads(rec)
        for e in V.iter_errors(d):
            loc = "/".join(str(p) for p in e.absolute_path)
            if e.validator == "oneOf":
                cls = (e.instance.get("type") or {}).get("class") if isinstance(e.instance, dict) else None
                best = min((s for s in e.context), key=lambda s: len(list(s.absolute_path)) * 0 + len(s.message), default=None)
                # pick the subschema error for the matching class
                inner = [s for s in e.context if cls and f"ManagedRef_{cls}" in str(list(s.schema_path)) ] or []
                errs.append(f"{loc}: references entry class={cls!r} matches no variant" if not cls or f"ManagedRef_{cls}" not in defs else f"{loc}: {cls} entry invalid")
                tally[f"oneOf class={cls}"] += 1
                if cls and f"ManagedRef_{cls}" in defs:
                    sub = Draft202012Validator({"$defs": defs, **defs[f"ManagedRef_{cls}"]})
                    for se in sub.iter_errors(e.instance):
                        errs.append(f"  {cls}/{'/'.join(map(str, se.absolute_path))}: {se.message[:160]}")
                        key = se.message.split("'")[1] if se.validator in ("required", "additionalProperties") and "'" in se.message else se.validator
                        tally[f"{cls}: {se.validator} {key}"] += 1
                continue
            errs.append(f"{loc}: {e.message[:200]}")
            key = e.message.split("'")[1] if e.validator in ("required", "additionalProperties") and "'" in e.message else e.validator
            tally[f"{loc.split('/')[-1] if e.validator != 'required' else loc}: {e.validator} {key}"] += 1
        refs = {r["rid"]: r["type"]["class"] for r in (d.get("references") or {}).get("RefIds", [])}
        out = []; ptrs({k: v for k, v in d.items() if k != "references"}, schema, "$", out)
        for r in (d.get("references") or {}).get("RefIds", []):
            cls = r["type"]["class"]
            if cls and cls in defs: ptrs(r.get("data", {}), defs[cls], f"ref:{cls}#{r['rid']}", out)
        # Unity writes each Trial Type's template once: a block's trial config holder must point at the SAME rid as the
        # library's live template (the Unity editor matches them by object identity, Task2dValidations.DeleteTrialTemplate).
        t2 = (d.get("m_TaskData") or {}).get("m_task2d") or {}
        lib = set()
        for tset in t2.get("m_listTrialLibrary") or []:
            for root in tset.get("m_listRoots") or []:
                for k, v in root.items():
                    if isinstance(v, dict) and v.get("rid", -2) != -2: lib.add(v["rid"])
        for r in (d.get("references") or {}).get("RefIds", []):
            if r["type"]["class"] == "Task2dBlockNode":
                for i, h in enumerate((r.get("data") or {}).get("m_listTrialConfigHolders") or []):
                    hr = (h.get("m_trial2DTemplate") or {}).get("rid", -2)
                    if hr != -2 and lib and hr not in lib:
                        errs.append(f"ref:Task2dBlockNode#{r['rid']}.m_listTrialConfigHolders[{i}]: rid {hr} is not a library template (write the library's rid, not a copy)")
                        tally["holder rid not shared with library"] += 1
        for path, rid, base in out:
            if rid == -2: continue
            if rid not in refs: errs.append(f"{path}: rid {rid} not in references"); tally["dangling rid"] += 1
            elif base not in bases.get(refs[rid], {refs[rid]}): errs.append(f"{path}: rid {rid} is {refs[rid]}, not a {base}"); tally[f"wrong family {refs[rid]} for {base}"] += 1
    per_file[f] = errs
for f, errs in per_file.items():
    print(f"{'PASS' if not errs else 'FAIL'} {len(errs):4d}  {f}")
    if "--summary" not in sys.argv:
        for e in errs[:40]: print("     ", e)
print("\nTALLY (most common first)")
for k, n in tally.most_common(60): print(f"{n:5d}  {k}")
