let lastSentCode: string | null = null;

// __mocks__/nodemailer.ts
export const sendMail = jest.fn().mockImplementation(({ to, html }) => {
  const match = html.match(/(\d{4})/);
  lastSentCode = match ? match[1] : null;

  return Promise.resolve({
    accepted: [to],
    rejected: [],
    messageId: '<test-msg>',
  });
});

export default {
  createTransport: jest.fn().mockReturnValue({ sendMail }),
};

export const getLastSentCode = () => lastSentCode;
