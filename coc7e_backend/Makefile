CC = gcc
CFLAGS = -Wall -O2
LDFLAGS = -lws2_32
SRC = main.c db.c ai_bridge.c word_parser.c utils.c
OBJ = $(SRC:.c=.o)
TARGET = coc7e_backend

all: $(TARGET)

$(TARGET): $(OBJ)
	$(CC) $(CFLAGS) -o $@ $^ $(LDFLAGS)

%.o: %.c %.h
	$(CC) $(CFLAGS) -c $<

main.o: main.c db.h ai_bridge.h word_parser.h utils.h

clean:
	del /Q $(OBJ) $(TARGET) 2>nul || true
