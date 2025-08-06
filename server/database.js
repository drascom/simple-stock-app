const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const isPkg = typeof process.pkg !== 'undefined';
const DB_PATH = isPkg
  ? path.join(path.dirname(process.execPath), 'stock.db')
  : path.join(__dirname, 'stock.db');

const db = new sqlite3.Database(DB_PATH, (err) => {
    if (err) {
        console.error('Error connecting to database:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        initializeDb();
    }
});

function initializeDb() {
    db.serialize(() => {
        // Create items table
        db.run(`
            CREATE TABLE IF NOT EXISTS inventory_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                quantity_per_pack INTEGER NOT NULL DEFAULT 1
            )
        `, (err) => {
            if (err) {
                console.error('Error creating items table:', err.message);
            } else {
                console.log('Items table checked/created.');
                seedItemsTable();
            }
        });

        // Create stock table
        db.run(`
            CREATE TABLE IF NOT EXISTS stock (
                inventory_item_id INTEGER PRIMARY KEY,
                total_units INTEGER DEFAULT 0,
                FOREIGN KEY(inventory_item_id) REFERENCES inventory_items(id) ON DELETE CASCADE
            )
        `, (err) => {
            if (err) {
                console.error('Error creating stock table:', err.message);
            } else {
                console.log('Stock table checked/created.');
            }
        });

        // Create usage table
        db.run(`
            CREATE TABLE IF NOT EXISTS usage (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                usage_date TEXT NOT NULL,
                inventory_item_id INTEGER,
                used_units INTEGER,
                FOREIGN KEY(inventory_item_id) REFERENCES inventory_items(id) ON DELETE CASCADE
            )
        `, (err) => {
            if (err) {
                console.error('Error creating usage table:', err.message);
            } else {
                console.log('Usage table checked/created.');
            }
        });
    });
}

function seedItemsTable() {
    const items = [
        ['5 cm Gauze Pad', 100],
        ['10 cm Gauze Pad', 100],
        ['5 cm x 4 m Roll Comfort Gauze Bandages', 1],
        ['27G Needle with 6 cm Length', 100],
        ['3 mL Syringe', 100],
        ['25G Needle', 100],
        ['30G Needle', 100],
        ['5 mL Syringe', 100],
        ['10 mL Syringe', 100],
        ['18G Needle', 100],
        ['Size 6.5 Sterile Gloves', 50],
        ['Size 7 Sterile Gloves', 50],
        ['Size 7.5 Sterile Gloves', 50],
        ['Non-Sterile Small Gloves', 50],
        ['Non-Sterile Medium Gloves', 50],
        ['Non-Sterile Large Gloves', 50],
        ['Isotonic Solution irrigation 1 L', 10],
        ['Underpads for Patients (60cm x 90 cm)', 20],
        ['Shaving Razer', 1],
        ['Staff Gown', 10],
        ['Blue IV Cannula', 50],
        ['Clinell Wet Wipes', 100],
        ['Clinell Alcohol Swabs', 100],
        ['TLAB PRP Tube', 2],
        ['Sterile Gallipots', 10],
        ['Iodine', 1],
        ['Hibby Scrub', 1],
        ['Mask', 50],
        ['Bonet', 100],
        ['Implanting Forceps', 1],
        ['Petri Dishes', 20],
        ['Extracting Forceps', 1],
        ['Punch - 7mm x 4mm', 5],
        ['Punch - 8mm x 4mm', 5],
        ['Punch - 7mm x 5mm', 10],
        ['Punch - 7.5mm x 5mm', 10],
        ['Punch - 8mm x 5mm', 10],
        ['IV Set', 10],
        ['Patient Socks', 10],
        ['Sapphire Blade', 1],
        ['Blade', 1],
        ['Adrenaline Ampoule', 10],
        ['Dexamethasone', 10],
        ['Lidocaine %1 10mL', 10],
        ['Bupivacaine 10mL', 10],
        ['Chlorpheniramine', 10],
        ['Paracetamol 100mL/1000mg', 10],
        ['NaCl Saline 500mL', 10],
        ['Sodium Bicarbonate', 10]
    ];

    db.get("SELECT COUNT(*) AS count FROM inventory_items", (err, row) => {
        if (err) {
            console.error('Error checking items table:', err.message);
            return;
        }
        if (row.count === 0) {
            db.serialize(() => {
                const stmt = db.prepare("INSERT INTO inventory_items (name, quantity_per_pack) VALUES (?, ?)");
                items.forEach(item => {
                    stmt.run(item[0], item[1], (err) => {
                        if (err) {
                            console.error(`Error inserting item ${item[0]}:`, err.message);
                        }
                    });
                });
                stmt.finalize(() => {
                    console.log('Items table seeded.');
                });
            });
        } else {
            console.log('Items table already contains data. Skipping seeding.');
        }
    });
}

module.exports = db;