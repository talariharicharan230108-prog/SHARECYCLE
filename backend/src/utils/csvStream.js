'use strict';

const { Transform } = require('stream');

/**
 * Neutralizes CSV formula injection (=, +, -, @, \t, \r)
 * and escapes quotes, commas, and newlines per RFC 4180.
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Node.js Transform stream converting MongoDB cursor documents into RFC-4180 CSV
 * rows on the fly with O(1) memory overhead.
 */
class CsvTransformStream extends Transform {
  constructor(columns) {
    super({ writableObjectMode: true, readableObjectMode: false });
    this.columns = columns;
    this.headerSent = false;
  }

  _pushHeaderIfNeeded() {
    if (!this.headerSent) {
      const header = this.columns.map((col) => escapeCsvCell(col.label)).join(',') + '\r\n';
      this.push(header);
      this.headerSent = true;
    }
  }

  _transform(doc, _encoding, callback) {
    try {
      this._pushHeaderIfNeeded();
      const row = this.columns
        .map((col) => {
          const val = typeof col.value === 'function' ? col.value(doc) : doc[col.key];
          return escapeCsvCell(val);
        })
        .join(',');
      callback(null, `${row}\r\n`);
    } catch (err) {
      callback(err);
    }
  }

  _flush(callback) {
    this._pushHeaderIfNeeded();
    callback();
  }
}

module.exports = {
  escapeCsvCell,
  CsvTransformStream,
};
