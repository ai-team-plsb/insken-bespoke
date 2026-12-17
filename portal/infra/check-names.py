"""Offline render check. No AWS calls, changes nothing.

Resolves template.yaml and quick.yaml for EnvName=poc (Csp=off) and compares every resource
with the same file at git HEAD (the templates as deployed). Any difference is listed.
Also prints the physical names for poc and test.

Run from portal\infra:  python check-names.py [--head-ref HEAD]
Needs PyYAML (installed with cfn-lint).
"""
import re
import subprocess
import sys

import yaml

ACCOUNT, REGION = '141287515082', 'ap-southeast-2'
FILES = ['template.yaml', 'quick.yaml']
NOVALUE = object()
# Intended difference: the only new thing poc gets is the ENV_NAME variable.
EXPECTED = {"/ApiFunction/Properties/Environment/Variables/ENV_NAME: only in new = 'poc'"}


class Tagged:
    def __init__(self, tag, value):
        self.tag, self.value = tag, value


def _ctor(loader, suffix, node):
    if isinstance(node, yaml.ScalarNode):
        v = loader.construct_scalar(node)
        if suffix == 'GetAtt':
            v = v.split('.', 1)
    elif isinstance(node, yaml.SequenceNode):
        v = loader.construct_sequence(node, deep=True)
    else:
        v = loader.construct_mapping(node, deep=True)
    return Tagged(suffix, v)


yaml.SafeLoader.add_multi_constructor('!', _ctor)


class Resolver:
    def __init__(self, doc, params):
        self.doc = doc
        self.params = {}
        for k, v in (doc.get('Parameters') or {}).items():
            self.params[k] = params.get(k, v.get('Default', ''))
        self.maps = doc.get('Mappings') or {}
        self.conds = {}
        for k, v in (doc.get('Conditions') or {}).items():
            self.conds[k] = self.r(v)

    def pseudo(self, n):
        return {'AWS::AccountId': ACCOUNT, 'AWS::Region': REGION, 'AWS::StackName': 'STACK'}.get(n)

    def ref(self, n):
        if n in self.params:
            return self.params[n]
        if self.pseudo(n) is not None:
            return self.pseudo(n)
        if n == 'AWS::NoValue':
            return NOVALUE
        res = (self.doc.get('Resources') or {}).get(n)
        if res is not None:
            props = res.get('Properties') or {}
            if res['Type'] == 'AWS::Athena::WorkGroup':
                return self.r(props['Name'])
            if res['Type'] == 'AWS::Glue::Database':
                return self.r(props['DatabaseInput']['Name'])
        return 'REF:' + n

    def sub(self, s, extra):
        def rep(m):
            k = m.group(1)
            if k in extra:
                return str(extra[k])
            if '.' in k:
                return 'GETATT:' + k
            return str(self.ref(k))
        return re.sub(r'\$\{([^}]+)\}', rep, s)

    def r(self, x):
        if isinstance(x, Tagged):
            t, v = x.tag, x.value
            if t == 'Ref':
                return self.ref(v)
            if t == 'Sub':
                if isinstance(v, list):
                    extra = {k: self.r(val) for k, val in v[1].items()}
                    return self.sub(v[0], extra)
                return self.sub(v, {})
            if t == 'FindInMap':
                a, b, c = (self.r(i) for i in v)
                return self.maps[a][b][c]
            if t == 'If':
                c, yes, no = v
                return self.r(yes if self.conds[c] else no)
            if t == 'Equals':
                return self.r(v[0]) == self.r(v[1])
            if t == 'Not':
                return not self.r(v[0])
            if t == 'GetAtt':
                return 'GETATT:' + '.'.join(v)
            if t == 'Join':
                return v[0].join(str(self.r(i)) for i in v[1])
            raise ValueError('unhandled intrinsic ' + t)
        if isinstance(x, dict) and list(x) == ['Fn::Sub']:
            return self.r(Tagged('Sub', x['Fn::Sub']))
        if isinstance(x, dict):
            out = {}
            for k, v in x.items():
                rv = self.r(v)
                if rv is not NOVALUE:
                    out[k] = rv
            return out
        if isinstance(x, list):
            return [i for i in (self.r(v) for v in x) if i is not NOVALUE]
        return x

    def resources(self):
        out = {}
        for name, res in (self.doc.get('Resources') or {}).items():
            cond = res.get('Condition')
            if cond and not self.conds[cond]:
                continue
            out[name] = {'Type': res['Type'], 'Properties': self.r(res.get('Properties') or {})}
        return out

    def outputs(self):
        return {k: self.r(v['Value']) for k, v in (self.doc.get('Outputs') or {}).items()}


def load_head(path, ref):
    text = subprocess.check_output(['git', 'show', '%s:portal/infra/%s' % (ref, path)]).decode('utf-8')
    return yaml.safe_load(text)


def diff(a, b, path=''):
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)):
            if k not in a:
                yield '%s/%s: only in new = %r' % (path, k, b[k])
            elif k not in b:
                yield '%s/%s: only in HEAD = %r' % (path, k, a[k])
            else:
                yield from diff(a[k], b[k], path + '/' + str(k))
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for i, (x, y) in enumerate(zip(a, b)):
            yield from diff(x, y, '%s[%d]' % (path, i))
    elif a != b:
        yield '%s: HEAD %r != new %r' % (path, a, b)


NAME_KEYS = ('BucketName', 'UserPoolName', 'ClientName', 'LogGroupName', 'RoleName', 'FunctionName',
             'Name', 'Comment', 'DataSourceId', 'DataSetId', 'DashboardId', 'PolicyName')


def names(resources):
    rows = []
    for rid, res in resources.items():
        p = res['Properties']
        for k in NAME_KEYS:
            if isinstance(p.get(k), str):
                rows.append((rid, k, p[k]))
        if res['Type'] == 'AWS::Glue::Database':
            rows.append((rid, 'DatabaseInput.Name', p['DatabaseInput']['Name']))
        if res['Type'] == 'AWS::CloudFront::Distribution':
            rows.append((rid, 'DistributionConfig.Comment', p['DistributionConfig']['Comment']))
        if res['Type'] == 'AWS::CloudFront::ResponseHeadersPolicy':
            rows.append((rid, 'PolicyConfig.Name', p['ResponseHeadersPolicyConfig']['Name']))
        if res['Type'] == 'AWS::CloudFront::OriginAccessControl':
            rows.append((rid, 'OAC.Name', p['OriginAccessControlConfig']['Name']))
        if res['Type'] == 'AWS::Lambda::Function':
            for k in ('QUICK_DASHBOARD_ID', 'QUICK_GROUP', 'ENV_NAME'):
                if k in p['Environment']['Variables']:
                    rows.append((rid, 'env ' + k, p['Environment']['Variables'][k]))
    return rows


def main():
    ref = 'HEAD'
    if '--head-ref' in sys.argv:
        ref = sys.argv[sys.argv.index('--head-ref') + 1]
    bad = 0
    table = {}
    for f in FILES:
        with open(f, encoding='utf-8') as fh:
            new = yaml.safe_load(fh)
        old = load_head(f, ref)
        old_res = Resolver(old, {}).resources()
        new_poc = Resolver(new, {'EnvName': 'poc', 'Csp': 'off'})
        new_res = new_poc.resources()
        diffs = [d for d in diff(old_res, new_res) if d not in EXPECTED]
        old_out = Resolver(old, {}).outputs()
        new_out = {k: v for k, v in new_poc.outputs().items() if k in old_out}
        diffs += ['outputs' + d for d in diff(old_out, new_out)]
        print('%s: %d resources at %s, %d with EnvName=poc Csp=off, %d differences (ENV_NAME added is expected)' % (f, len(old_res), ref, len(new_res), len(diffs)))
        for d in diffs:
            print('  DIFF', d)
        bad += len(diffs)
        test_res = Resolver(new, {'EnvName': 'test', 'Csp': 'on'}).resources()
        for rid, k, v in names(new_res):
            table[(f, rid, k)] = [v, None]
        for rid, k, v in names(test_res):
            table.setdefault((f, rid, k), [None, None])[1] = v
    print('\n%-14s %-28s %-24s %-52s %s' % ('file', 'resource', 'property', 'poc', 'test'))
    for (f, rid, k), (a, b) in table.items():
        print('%-14s %-28s %-24s %-52s %s' % (f, rid, k, a, b))
    print('\nRESULT:', 'poc render identical to HEAD' if bad == 0 else '%d differences' % bad)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
