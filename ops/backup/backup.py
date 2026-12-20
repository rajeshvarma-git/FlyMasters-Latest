"""Railway cron entrypoint. Only ciphertext may touch the temporary volume."""
import os
import re
import subprocess
import sys
import tempfile
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit, unquote
from uuid import uuid4

PREFIX = 'flymasters/nightly/'
REQUIRED = ('ENDPOINT','BUCKET','ACCESS_KEY_ID','SECRET_ACCESS_KEY','AGE_RECIPIENT','ALERT_URL')
def config(env):
    values = {key: env.get('BACKUP_S3_'+key,'') for key in REQUIRED}
    if not any(values.values()):
        return None
    if not all(values.values()) or not all(values[k].startswith('https://') for k in ('ENDPOINT','ALERT_URL')):
        raise ValueError('incomplete configuration')
    return values

def dump(path, url, recipient):
    db = urlsplit(url)
    if db.scheme not in ('postgres','postgresql') or not db.hostname or not db.path.strip('/'):
        raise ValueError('database required')
    env = dict(PATH=os.environ['PATH'],PGHOST=db.hostname,PGPORT=str(db.port or 5432),
               PGUSER=unquote(db.username),PGPASSWORD=unquote(db.password),
               PGDATABASE=unquote(db.path[1:]),PGSSLMODE='require',PGCONNECT_TIMEOUT='15')
    with subprocess.Popen(['pg_dump','-Fc','-Z6'],stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL,env=env) as pg:
        try:
            subprocess.run(['age','-r',recipient,'-o',str(path)],stdin=pg.stdout,
                           check=True,timeout=10800,stderr=subprocess.DEVNULL,env={'PATH':env['PATH']})
            if pg.wait(timeout=60) or not path.stat().st_size:
                raise RuntimeError('dump failed')
        finally:
            if pg.poll() is None:
                pg.kill()

def archive(client,bucket,path,now):
    key = PREFIX + now.strftime('%Y%m%dT%H%M%SZ-') + uuid4().hex + '.dump.age'
    client.upload_file(str(path),bucket,key)
    if client.head_object(Bucket=bucket,Key=key)['ContentLength'] != path.stat().st_size:
        raise RuntimeError('size mismatch')
    for page in client.get_paginator('list_objects_v2').paginate(Bucket=bucket,Prefix=PREFIX):
        for obj in page.get('Contents',[]):
            if (re.fullmatch(PREFIX+r'\d{8}T\d{6}Z-[a-f0-9]{32}\.dump\.age',obj['Key'])
                and obj['LastModified'] < now-timedelta(days=30)):
                client.delete_object(Bucket=bucket,Key=obj['Key'])

def main():
    c = config(os.environ)
    if not c:
        print('backup disabled')
        return
    import boto3
    client = boto3.client('s3',endpoint_url=c['ENDPOINT'],region_name=os.getenv('BACKUP_S3_REGION','auto'),
                          aws_access_key_id=c['ACCESS_KEY_ID'],aws_secret_access_key=c['SECRET_ACCESS_KEY'])
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder)/'archive.age'
        dump(path,os.environ['DATABASE_URL'],c['AGE_RECIPIENT'])
        archive(client,c['BUCKET'],path,datetime.now(timezone.utc))
    print('backup verified by size')

def run():
    try:
        main()
        return 0
    except Exception:
        print('nightly backup failed',file=sys.stderr)
        url = os.getenv('BACKUP_S3_ALERT_URL','')
        if url.startswith('https://'):
            try:
                req = urllib.request.Request(url,data=b'{"text":"FlyMasters nightly backup failed"}',
                                             headers={'Content-Type':'application/json'})
                with urllib.request.urlopen(req,timeout=10):
                    pass
            except Exception:
                print('backup alert delivery failed',file=sys.stderr)
        return 1

if __name__ == '__main__':
    sys.exit(run())
