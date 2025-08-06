const express = require('express');
const path = require('path');
const db = require('./database'); // Import the database connection
const PDFDocument = require('pdfkit');
const { stringify } = require('csv-stringify');
const { exec } = require('child_process');
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse JSON bodies
app.use(express.json());

// API Endpoints

// GET /api/inventory_items - Fetch all inventory items and their current stock
app.get('/api/inventory_items', (req, res) => {
    const query = `
        SELECT
            ii.id,
            ii.name,
            ii.quantity_per_pack,
            COALESCE(s.total_units, 0) AS total_units
        FROM
            inventory_items ii
        LEFT JOIN
            stock s ON ii.id = s.inventory_item_id
        ORDER BY ii.name;
    `;
    db.all(query, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        const items = rows.map(item => ({
            ...item,
            packs: Math.floor(item.total_units / item.quantity_per_pack),
            units: item.total_units % item.quantity_per_pack
        }));
        res.json(items);
    });
});

// POST /api/inventory_items - Add a new inventory item
app.post('/api/inventory_items', (req, res) => {
    const { name, quantity_per_pack } = req.body;
    if (!name || !quantity_per_pack) {
        return res.status(400).json({ error: 'Name and quantity_per_pack are required.' });
    }
    db.run(`INSERT INTO inventory_items (name, quantity_per_pack) VALUES (?, ?)`, [name, quantity_per_pack], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.status(201).json({ id: this.lastID, name, quantity_per_pack });
    });
});

// DELETE /api/inventory_items/:id - Delete an inventory item
app.delete('/api/inventory_items/:id', (req, res) => {
    const { id } = req.params;
    db.run(`DELETE FROM inventory_items WHERE id = ?`, id, function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        if (this.changes === 0) {
            return res.status(404).json({ error: 'Inventory item not found.' });
        }
        res.json({ message: 'Inventory item deleted successfully.', id });
    });
});

// PUT /api/inventory_items/:id - Update an inventory item
app.put('/api/inventory_items/:id', (req, res) => {
    const { id } = req.params;
    const { name, quantity_per_pack, packs_to_add, units_to_add, updateMode } = req.body;

    if (!name || !quantity_per_pack || isNaN(parseInt(quantity_per_pack)) || parseInt(quantity_per_pack) <= 0 || packs_to_add === undefined || isNaN(parseInt(packs_to_add)) || units_to_add === undefined || isNaN(parseInt(units_to_add))) {
        return res.status(400).json({ error: 'Valid name, a positive integer for quantity_per_pack, and valid integers for packs_to_add and units_to_add are required.' });
    }

    const newQuantityPerPack = parseInt(quantity_per_pack);
    const packsToAdd = parseInt(packs_to_add);
    const unitsToAdd = parseInt(units_to_add);

    db.serialize(() => {
        db.run("BEGIN TRANSACTION;");

        const query = `
            SELECT
                i.quantity_per_pack,
                s.total_units
            FROM
                inventory_items i
            LEFT JOIN
                stock s ON i.id = s.inventory_item_id
            WHERE
                i.id = ?
        `;

        db.get(query, [id], (err, row) => {
            if (err) {
                db.run("ROLLBACK;");
                return res.status(500).json({ error: `Failed to fetch item data: ${err.message}` });
            }
            if (!row) {
                db.run("ROLLBACK;");
                return res.status(404).json({ error: 'Inventory item not found.' });
            }

            const currentTotalUnits = row.total_units || 0;

            let totalUnits;
            if (updateMode === 'replace') {
                // In 'replace' mode, the input is treated as the new total pack count.
                totalUnits = (packsToAdd * newQuantityPerPack) + unitsToAdd;
            } else { // Default to 'add' behavior
                // In 'add' mode, we add the input packs and units to the current stock.
                totalUnits = currentTotalUnits + (packsToAdd * newQuantityPerPack) + unitsToAdd;
            }


            db.run(`UPDATE inventory_items SET name = ?, quantity_per_pack = ? WHERE id = ?`, [name, newQuantityPerPack, id], function(err) {
                if (err) {
                    db.run("ROLLBACK;");
                    return res.status(500).json({ error: `Failed to update inventory item: ${err.message}` });
                }

                const updateStockQuery = `
                    INSERT INTO stock (inventory_item_id, total_units) VALUES (?, ?)
                    ON CONFLICT(inventory_item_id) DO UPDATE SET
                        total_units = ?
                `;
                db.run(updateStockQuery, [id, totalUnits, totalUnits], function(err) {
                    if (err) {
                        db.run("ROLLBACK;");
                        return res.status(500).json({ error: `Failed to update stock: ${err.message}` });
                    }
                    
                    db.run("COMMIT;", (commitErr) => {
                        if (commitErr) {
                            return res.status(500).json({ error: `Failed to commit transaction: ${commitErr.message}` });
                        }
                        res.json({ message: 'Inventory item and stock updated successfully.', id });
                    });
                });
            });
        });
    });
});

// POST /api/stock/add - Add stock (in boxes)
app.post('/api/stock/add', (req, res) => {
    const { inventory_item_id, packs_to_add } = req.body;
    if (!inventory_item_id || packs_to_add === undefined || packs_to_add < 0) {
        return res.status(400).json({ error: 'inventory_item_id and packs_to_add (non-negative) are required.' });
    }

    db.get(`SELECT quantity_per_pack FROM inventory_items WHERE id = ?`, [inventory_item_id], (err, item) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        if (!item) {
            return res.status(404).json({ error: 'Inventory item not found.' });
        }

        const unitsToAdd = packs_to_add * item.quantity_per_pack;

        db.run(`
            INSERT INTO stock (inventory_item_id, total_units) VALUES (?, ?)
            ON CONFLICT(inventory_item_id) DO UPDATE SET
                total_units = total_units + ?
        `, [inventory_item_id, unitsToAdd, unitsToAdd], function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ message: 'Stock updated successfully.', inventory_item_id, packs_added: packs_to_add, units_added: unitsToAdd });
        });
    });
});

// GET /api/usage/history - Fetch all usage history
app.get('/api/usage/history', (req, res) => {
    const query = `
        SELECT
            u.id,
            u.usage_date,
            u.used_units,
            ii.name AS item_name
        FROM
            usage u
        JOIN
            inventory_items ii ON u.inventory_item_id = ii.id
        ORDER BY u.usage_date DESC, ii.name;
    `;
    db.all(query, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

// GET /api/usage/history/:date - Fetch usage details for a specific date
app.get('/api/usage/history/:date', (req, res) => {
    const { date } = req.params;
    const query = `
        SELECT
            u.id,
            u.inventory_item_id,
            u.used_units,
            ii.name AS item_name
        FROM
            usage u
        JOIN
            inventory_items ii ON u.inventory_item_id = ii.id
        WHERE
            u.usage_date = ?
        ORDER BY ii.name;
    `;
    db.all(query, [date], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

// PUT /api/usage/history/:date - Update usage for a specific date
app.put('/api/usage/history/:date', (req, res) => {
    const { date } = req.params;
    const { usage_data } = req.body; // Array of { inventory_item_id, used_units }

    if (!usage_data || !Array.isArray(usage_data)) {
        return res.status(400).json({ error: 'usage_data (array) is required.' });
    }

    db.serialize(() => {
        db.run("BEGIN TRANSACTION;");

        // First, revert stock for the items on this date
        const revertStockStmt = db.prepare(`
            UPDATE stock
            SET total_units = total_units + ?
            WHERE inventory_item_id = ?;
        `);
        const deleteUsageStmt = db.prepare(`DELETE FROM usage WHERE usage_date = ? AND inventory_item_id = ?;`);

        // Get current usage for the date to revert stock
        db.all(`SELECT inventory_item_id, used_units FROM usage WHERE usage_date = ?`, [date], (err, oldUsage) => {
            if (err) {
                console.error('Error fetching old usage for rollback:', err.message);
                db.run("ROLLBACK;");
                return res.status(500).json({ error: 'Failed to fetch old usage for rollback.' });
            }

            oldUsage.forEach(entry => {
                revertStockStmt.run(entry.used_units, entry.inventory_item_id, (err) => {
                    if (err) console.error('Error reverting stock:', err.message);
                });
                deleteUsageStmt.run(date, entry.inventory_item_id, (err) => {
                    if (err) console.error('Error deleting old usage:', err.message);
                });
            });

            revertStockStmt.finalize();
            deleteUsageStmt.finalize();

            // Then, insert new usage and update stock
            const insertUsageStmt = db.prepare(`INSERT INTO usage (usage_date, inventory_item_id, used_units) VALUES (?, ?, ?)`);
            const updateStockStmt = db.prepare(`
                UPDATE stock
                SET total_units = MAX(0, total_units - ?)
                WHERE inventory_item_id = ?;
            `);

            let hasError = false;
            usage_data.forEach(entry => {
                const { inventory_item_id, used_units } = entry;
                if (used_units > 0) {
                    insertUsageStmt.run(date, inventory_item_id, used_units, function(err) {
                        if (err) {
                            console.error(`Error inserting new usage for inventory item ${inventory_item_id}:`, err.message);
                            hasError = true;
                        }
                    });
                    updateStockStmt.run(used_units, inventory_item_id, function(err) {
                        if (err) {
                            console.error(`Error updating stock for inventory item ${inventory_item_id}:`, err.message);
                            hasError = true;
                        }
                    });
                }
            });

            insertUsageStmt.finalize();
            updateStockStmt.finalize();

            if (hasError) {
                db.run("ROLLBACK;", (err) => {
                    if (err) console.error('Error rolling back transaction:', err.message);
                    res.status(500).json({ error: 'An error occurred during usage update. Transaction rolled back.' });
                });
            } else {
                db.run("COMMIT;", (err) => {
                    if (err) {
                        console.error('Error committing transaction:', err.message);
                        res.status(500).json({ error: 'An error occurred while updating usage.' });
                    } else {
                        res.json({ message: 'Usage updated successfully.' });
                    }
                });
            }
        });
    });
});

// POST /api/usage - Save daily usage sheet (in pieces)
app.post('/api/usage', (req, res) => {
    const { usage_data, usage_date } = req.body; // usage_data is an array of { inventory_item_id, used_units }
    if (!usage_data || !Array.isArray(usage_data) || !usage_date) {
        return res.status(400).json({ error: 'usage_data (array) and usage_date are required.' });
    }

    db.serialize(() => {
        db.run("BEGIN TRANSACTION;");
        const stmtUsage = db.prepare(`INSERT INTO usage (usage_date, inventory_item_id, used_units) VALUES (?, ?, ?)`);
        const stmtStockUpdate = db.prepare(`
            UPDATE stock
            SET total_units = MAX(0, total_units - ?)
            WHERE inventory_item_id = ?;
        `);

        let hasError = false;
        usage_data.forEach(entry => {
            const { inventory_item_id, used_units } = entry;
            if (used_units > 0) {
                stmtUsage.run(usage_date, inventory_item_id, used_units, function(err) {
                    if (err) {
                        console.error(`Error inserting usage for inventory item ${inventory_item_id}:`, err.message);
                        hasError = true;
                    }
                });
                stmtStockUpdate.run(used_units, inventory_item_id, function(err) {
                    if (err) {
                        console.error(`Error updating stock for inventory item ${inventory_item_id}:`, err.message);
                        hasError = true;
                    }
                });
            }
        });

        stmtUsage.finalize();
        stmtStockUpdate.finalize();

        if (hasError) {
            db.run("ROLLBACK;", (err) => {
                if (err) console.error('Error rolling back transaction:', err.message);
                res.status(500).json({ error: 'An error occurred during usage submission. Transaction rolled back.' });
            });
        } else {
            db.run("COMMIT;", (err) => {
                if (err) {
                    console.error('Error committing transaction:', err.message);
                    res.status(500).json({ error: 'An error occurred while saving usage.' });
                } else {
                    res.json({ message: 'Daily usage saved and stock updated successfully.' });
                }
            });
        }
    });
});

// GET /api/inventory_items/pdf - Generate and serve PDF of current stock
app.get('/api/inventory_items/pdf', (req, res) => {
    const query = `
        SELECT
            ii.name,
            ii.quantity_per_pack,
            COALESCE(s.total_units, 0) AS total_units
        FROM
            inventory_items ii
        LEFT JOIN
            stock s ON ii.id = s.inventory_item_id
        ORDER BY ii.name;
    `;
    db.all(query, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }

        const doc = new PDFDocument();
        let filename = 'current_stock.pdf';
        filename = encodeURIComponent(filename);
        res.setHeader('Content-disposition', 'attachment; filename="' + filename + '"');
        res.setHeader('Content-type', 'application/pdf');

        doc.pipe(res);

        const currentDate = new Date().toLocaleDateString('en-GB'); // Format as DD/MM/YYYY
        doc.fontSize(20).text(`Current Stock List (${currentDate})`, { align: 'center' }).moveDown();
        doc.fontSize(12);

        const tableHeaders = ['Item Name', 'Units', 'Quantity per Pack'];
        const tableRows = rows.map(item => {
            const totalUnits = item.total_units;
            return [item.name, totalUnits, item.quantity_per_pack];
        });

        // Manually draw table
        const startX = 50;
        let currentY = doc.y + 20;
        const rowHeight = 20;
        const colWidths = [250, 100, 120]; // Adjusted column widths for 3 columns

        // Draw headers
        doc.font('Helvetica-Bold');
        tableHeaders.forEach((header, i) => {
            doc.text(header, startX + colWidths.slice(0, i).reduce((a, b) => a + b, 0), currentY, { width: colWidths[i], align: 'left' });
        });
        currentY += rowHeight;
        doc.strokeColor('#aaaaaa').lineWidth(1).moveTo(startX, currentY - 5).lineTo(startX + colWidths.reduce((a, b) => a + b, 0), currentY - 5).stroke();

        // Draw rows
        doc.font('Helvetica');
        tableRows.forEach(row => {
            row.forEach((cell, i) => {
                doc.text(cell.toString(), startX + colWidths.slice(0, i).reduce((a, b) => a + b, 0), currentY, { width: colWidths[i], align: 'left' });
            });
            currentY += rowHeight;
        });

        doc.end();
    });
});

// GET /api/inventory_items/csv - Generate and serve CSV of current stock
app.get('/api/inventory_items/csv', (req, res) => {
    const query = `
        SELECT
            ii.name,
            ii.quantity_per_pack,
            COALESCE(s.total_units, 0) AS total_units
        FROM
            inventory_items ii
        LEFT JOIN
            stock s ON ii.id = s.inventory_item_id
        ORDER BY ii.name;
    `;
    db.all(query, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }

        const data = rows.map(item => {
            const totalUnits = item.total_units;
            const currentPacks = Math.floor(totalUnits / item.quantity_per_pack);
            const remainingUnits = totalUnits % item.quantity_per_pack;
            return {
                'Item Name': item.name,
                'Packs': currentPacks,
                'Units': totalUnits,
                'Quantity per Pack': item.quantity_per_pack
            };
        });

        stringify(data, { header: true }, (err, output) => {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', 'attachment; filename="current_stock.csv"');
            res.send(output);
        });
    });
});

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, '../public')));

// Start the server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    const url = `http://localhost:${PORT}`;
    const command = process.platform === 'win32' ? 'start' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    exec(`${command} ${url}`);
});