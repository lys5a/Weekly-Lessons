const connection = require('../config/db');

function rollbackAndCallback(err, callback) {
  connection.rollback(() => {
    callback(err);
  });
}

function createPendingBooking(ownerId, petId, serviceId, bookingDate, callback) {
  connection.beginTransaction((beginError) => {
    if (beginError) {
      return callback(beginError);
    }

    const petCheckSql = 'SELECT id FROM pets WHERE id = ? AND owner_id = ? LIMIT 1';
    connection.query(petCheckSql, [petId, ownerId], (petError, petRows) => {
      if (petError) {
        return rollbackAndCallback(petError, callback);
      }

      if (!petRows || petRows.length === 0) {
        return rollbackAndCallback(null, (rollbackErr) => {
          callback(null, null);
        });
      }

      const serviceCheckSql = 'SELECT id, price FROM services WHERE id = ? AND is_active = 1 LIMIT 1';
      connection.query(serviceCheckSql, [serviceId], (serviceError, serviceRows) => {
        if (serviceError) {
          return rollbackAndCallback(serviceError, callback);
        }

        if (!serviceRows || serviceRows.length === 0) {
          return rollbackAndCallback(null, (rollbackErr) => {
            callback(null, null);
          });
        }

        const bookedPrice = serviceRows[0].price;
        const bookingSql = 'INSERT INTO service_bookings (pet_id, service_id, booking_status, booked_price, booking_date) VALUES (?, ?, ?, ?, ?)';

        connection.query(bookingSql, [petId, serviceId, 'pending', bookedPrice, bookingDate], (bookingError, bookingResult) => {
          if (bookingError) {
            return rollbackAndCallback(bookingError, callback);
          }

          const paymentSql = 'INSERT INTO payments (booking_id, amount, payment_status) VALUES (?, ?, ?)';
          connection.query(paymentSql, [bookingResult.insertId, bookedPrice, 'pending'], (paymentError, paymentResult) => {
            if (paymentError) {
              return rollbackAndCallback(paymentError, callback);
            }

            connection.commit((commitError) => {
              if (commitError) {
                return rollbackAndCallback(commitError, callback);
              }

              callback(null, {
                bookingId: bookingResult.insertId,
                paymentId: paymentResult.insertId
              });
            });
          });
        });
      });
    });
  });
}

function getBookingsByOwner(ownerId, callback) {
  const sql = `
    SELECT
      sb.id AS booking_id,
      sb.booking_date,
      p.name AS pet_name,
      s.name AS service_name,
      sb.booked_price,
      sb.booking_status,
      pm.payment_status
    FROM service_bookings sb
    JOIN pets p ON p.id = sb.pet_id
    JOIN services s ON s.id = sb.service_id
    LEFT JOIN payments pm ON pm.booking_id = sb.id
    WHERE p.owner_id = ?
    ORDER BY sb.created_at DESC, sb.id DESC
  `;

  connection.query(sql, [ownerId], callback);
}

module.exports = {
  createPendingBooking,
  getBookingsByOwner
};
