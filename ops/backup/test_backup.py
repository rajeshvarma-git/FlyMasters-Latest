import unittest
from unittest.mock import MagicMock, patch
import backup
from datetime import datetime,timezone,timedelta

class Backup(unittest.TestCase):
    def test_disabled_and_partial(self):
        self.assertIsNone(backup.config({}))
        with self.assertRaises(ValueError):
            backup.config({'BACKUP_S3_BUCKET':'test'})

    def test_retention(self):
        client,path = MagicMock(),MagicMock()
        now = datetime.now(timezone.utc)
        client.head_object.return_value = {'ContentLength':path.stat().st_size}
        key = backup.PREFIX+'20260101T000000Z-'+'a'*32+'.dump.age'
        client.get_paginator.return_value.paginate.return_value = [{'Contents':[
            {'LastModified':now-timedelta(days=n),'Key':k} for n,k in [(31,key),(29,key.replace('a'*32,'b'*32)),(31,'other')]
        ]}]
        backup.archive(client,'test',path,now)
        client.delete_object.assert_called_once_with(Bucket='test',Key=key)

    def test_no_cleanup_on_failed_verification(self):
        client = MagicMock()
        client.head_object.return_value = {'ContentLength':0}
        with self.assertRaises(RuntimeError):
            backup.archive(client,'test',MagicMock(),datetime.now(timezone.utc))
        client.delete_object.assert_not_called()

    @patch.dict(backup.os.environ,{'BACKUP_S3_ALERT_URL':'https://invalid.test'})
    @patch('backup.urllib.request.urlopen')
    @patch('backup.main',side_effect=ValueError('secret'))
    def test_alert(self,main,send):
        self.assertEqual(backup.run(),1)
        send.assert_called_once()
        self.assertNotIn(b'secret',send.call_args.args[0].data)

    @patch('backup.subprocess.run')
    @patch('backup.subprocess.Popen')
    def test_stream_and_failure(self,popen,encrypt):
        proc = popen.return_value.__enter__.return_value
        proc.wait.return_value = 1
        with self.assertRaises(RuntimeError):
            backup.dump(MagicMock(),'postgres://user:canary@localhost/test','age1public')
        self.assertEqual(popen.call_args.args[0],['pg_dump','-Fc','-Z6'])
        self.assertNotIn('canary',str(popen.call_args.args))
        self.assertNotIn('canary',str(encrypt.call_args.kwargs['env']))
        self.assertIs(encrypt.call_args.kwargs['stdin'],proc.stdout)
        self.assertTrue(encrypt.call_args.kwargs['check'])
