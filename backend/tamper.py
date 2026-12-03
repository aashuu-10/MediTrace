import sqlite3

c = sqlite3.connect('meditrace.db')
c.execute("UPDATE ledger_events SET location='Fake Warehouse' WHERE step='distributor'")
c.commit()
print('Tampered', c.total_changes, 'rows')