#!/usr/bin/env python3
"""Validate active project documents, template coverage, help parity and licensing."""
import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = ROOT / 'Project Documents Templates'
errors = []
expected_templates = {'ARCHITECTURE.md','CHANGELOG.md','CODE_OF_CONDUCT.md','CONTRIBUTING.md','DECISIONS.md','FAQ.md','LICENSE.md','README.md','RELEASE_PROCESS.md','ROADMAP.md','SECURITY.md','TESTING.md','TOC.md','USER_GUIDE.md','help_outline.md'}
if {p.name for p in TEMPLATES.glob('*.md')} != expected_templates:
    errors.append('Supplied template inventory changed or is missing; reconcile the audit map')
active = []
for template in sorted(TEMPLATES.glob('*.md')):
    target = ROOT / template.name
    if not target.is_file():
        errors.append(f'Missing project implementation: {template.name}')
    elif target.read_text().strip() == template.read_text().strip():
        errors.append(f'Unadapted source template copied into active document: {target.name}')
    else:
        active.append(target)
active.extend((ROOT / 'specs').rglob('*.md'))
active.extend((ROOT / 'docs/help').glob('*.md'))
active.extend(ROOT / p for p in [
    '.specify/memory/constitution.md', 'docs/product/product_requirements.md',
    'docs/process/dev_environment_setup.md', 'docs/process/template_document_audit.md',
    'docs/process/project_checklist.md', 'docs/design/command_reference.md',
    'docs/design/database_schema.md', 'docs/planning/task_kanban_acceptance.md',
    'docs/planning/task_kanban_sprint_backlog.md', 'calendar-todo-app/README.md',
])
placeholder = re.compile(r'\[PROJECT_NAME\]|\[FEATURE NAME\]|\[PRINCIPLE_\d[^]]*\]|\[SECTION_\d[^]]*\]|\[CONSTITUTION_VERSION\]|NEEDS CLARIFICATION|\[Add more user stories')
for path in active:
    if not path.exists():
        errors.append(f'Missing active document: {path.relative_to(ROOT)}')
        continue
    text = path.read_text()
    if path.name != 'LICENSE.md' and placeholder.search(text):
        errors.append(f'Generic template token in active document: {path.relative_to(ROOT)}')
    for target in re.findall(r'\]\(([^)]+)\)', text):
        target = target.strip().strip('<>')
        if re.match(r'^[a-zA-Z][a-zA-Z0-9+.-]*:', target) or target.startswith('#'):
            continue
        target = unquote(target.split('#')[0])
        if target and not (path.parent / target).exists():
            errors.append(f'Broken local link in {path.relative_to(ROOT)}: {target}')

catalog_path = ROOT / 'calendar-todo-app/ui/src/help/content.json'
catalog = json.loads(catalog_path.read_text())
ids = {t['id'] for t in catalog}
if len(ids) != len(catalog):
    errors.append('Duplicate help topic ID')
for topic in catalog:
    required = {'id', 'title', 'category', 'description', 'keywords', 'body', 'related'}
    if not required.issubset(topic) or not topic['body'] or not topic['keywords']:
        errors.append(f'Incomplete help topic: {topic.get("id")}')
        continue
    if any(id not in ids for id in topic['related']):
        errors.append(f'Unknown related help topic in {topic["id"]}')
    related = ', '.join(f'[{next(t["title"] for t in catalog if t["id"] == id)}]({id}.md)' for id in topic['related'])
    expected = f'# {topic["title"]}\n\n{topic["description"]}\n\n' + '\n\n'.join(topic['body']) + '\n\nRelated: ' + related + '\n'
    path = ROOT / 'docs/help' / f'{topic["id"]}.md'
    if '--sync-help' in sys.argv:
        path.write_text(expected)
    if not path.exists() or path.read_text() != expected:
        errors.append(f'Help article differs from runtime catalog: {topic["id"]}; run with --sync-help')
index = '# Local help article index\n\nThe runtime catalog is `calendar-todo-app/ui/src/help/content.json`. These articles\nare generated from the same content; the documentation validator checks parity.\n\n' + '\n'.join(f'- [{t["title"]}]({t["id"]}.md) — {t["category"]}' for t in catalog) + '\n'
index_path=ROOT/'docs/help/README.md'
if '--sync-help' in sys.argv:index_path.write_text(index)
if not index_path.exists() or index_path.read_text()!=index:errors.append('Help article index differs; run with --sync-help')
for name in ['package.json', 'calendar-todo-app/package.json', 'calendar-todo-app/ui/package.json']:
    if json.loads((ROOT / name).read_text()).get('license') != 'GPL-3.0-only':
        errors.append(f'Incorrect project license metadata: {name}')
for name in ['calendar-todo-app/core/Cargo.toml', 'calendar-todo-app/src-tauri/Cargo.toml']:
    if 'license = "GPL-3.0-only"' not in (ROOT / name).read_text():
        errors.append(f'Incorrect Rust license metadata: {name}')
license_text = (ROOT / 'calendar-todo-app/ui/src/help/gpl-3.0.txt').read_text()
if 'Version 3, 29 June 2007' not in license_text or not (ROOT / 'LICENSE.md').read_text().endswith(license_text):
    errors.append('Bundled and root GPL version 3 texts differ')
lock = json.loads((ROOT / 'calendar-todo-app/ui/package-lock.json').read_text())
if lock['packages'][''].get('license') != 'GPL-3.0-only':
    errors.append('UI package lock license metadata differs')
if errors:
    print('\n'.join(f'FAIL: {e}' for e in errors))
    raise SystemExit(1)
print(f'PASS: {len(list(TEMPLATES.glob("*.md")))} supplied templates implemented; {len(active)} active documents linked; {len(catalog)} help topics synchronized; GPL-3.0-only metadata aligned.')
